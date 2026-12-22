// Inert candidate. No listener, network, production path, automatic recovery or startup side effect.
import {DatabaseSync} from "node:sqlite";
import {closeSync,lstatSync,openSync,realpathSync} from "node:fs";
import {dirname,isAbsolute,resolve} from "node:path";
import {randomUUID} from "node:crypto";
const WINDOW=60000, MAX_ACTIVE=2, MAX_REQUESTS=30, MAX_EGRESS=60, MAX_FILE=1024*1024;
const fail=()=>{throw new Error("AGGREGATE_UNAVAILABLE");};
const identity=s=>[String(s.dev),String(s.ino)].join(":");
function inspect(file,missing=false){
  if(!isAbsolute(file)||resolve(file)!==file||typeof process.getuid!=="function")fail();
  const dir=dirname(file), d=lstatSync(dir);
  if(!d.isDirectory()||d.uid!==process.getuid()||(d.mode&0o777)!==0o700||realpathSync(dir)!==dir)fail();
  let f;
  try{f=lstatSync(file);}catch(e){if(!missing||e.code!=="ENOENT")throw e;}
  if(f&&(!f.isFile()||f.nlink!==1||f.uid!==process.getuid()||(f.mode&0o777)!==0o600||f.size>MAX_FILE))fail();
  for(const suffix of ["-journal","-wal","-shm"]){
    let s;try{s=lstatSync(file+suffix);}catch(e){if(e.code==="ENOENT")continue;throw e;}
    if(suffix!=="-journal"||!s.isFile()||s.uid!==process.getuid()||s.nlink!==1||(s.mode&0o777)!==0o600||s.size>MAX_FILE)fail();
  }
  return {directory:identity(d),file:f?identity(f):null};
}
function connect(file){
  const db=new DatabaseSync(file,{timeout:0,allowExtension:false});
  try{db.exec("PRAGMA busy_timeout=0; PRAGMA synchronous=FULL; PRAGMA trusted_schema=OFF;");
    return db;
  }catch(e){db.close();throw e;}
}
// Explicit isolated fixture initialization ONLY; never called by handler or at import.
// Existing file/sidecars are never opened for initialization or replaced.
export function initializeFixture(file){
  const before=inspect(file,true);
  if(before.file)fail();
  for(const suffix of ["-journal","-wal","-shm"]){
    try{lstatSync(file+suffix);fail();}catch(e){if(e.code!=="ENOENT")throw e;}
  }
  closeSync(openSync(file,"wx",0o600));
  const id=inspect(file), generation=randomUUID();
  if(id.directory!==before.directory)fail();
  const db=connect(file);
  try{
    db.exec("PRAGMA journal_mode=DELETE; PRAGMA application_id=1345598516; PRAGMA user_version=1; BEGIN IMMEDIATE;");
    db.exec("CREATE TABLE meta(generation TEXT PRIMARY KEY,last_seen INTEGER NOT NULL) STRICT;"+
      "CREATE TABLE leases(id TEXT PRIMARY KEY,egress INTEGER NOT NULL CHECK(egress BETWEEN 0 AND 2)) STRICT;"+
      "CREATE TABLE admissions(id TEXT PRIMARY KEY,at INTEGER NOT NULL) STRICT;"+
      "CREATE TABLE egress(id TEXT PRIMARY KEY,at INTEGER NOT NULL) STRICT;");
    db.prepare("INSERT INTO meta VALUES(?,0)").run(generation);
    db.exec("COMMIT");
  }finally{db.close();}
  const after=inspect(file);
  if(after.directory!==id.directory||after.file!==id.file)fail();
  return Object.freeze({...id,generation});
}
// All future cooperating workers must receive the SAME independently pinned seal.
// No process discovers/adopts a fresh generation on its own.
export function openAggregate(file,seal,{clock=Date.now}={}){
  if(!seal||typeof seal.generation!=="string"||typeof seal.file!=="string"||typeof seal.directory!=="string")fail();
  const pin=Object.freeze({...seal});
  const check=()=>{const a=inspect(file);if(a.file!==pin.file||a.directory!==pin.directory)fail();};
  check();
  function tx(fn){
    check();const db=connect(file);let began=false;
    try{
      check();
      if(db.prepare("PRAGMA journal_mode").get().journal_mode!=="delete"||
        db.prepare("PRAGMA application_id").get().application_id!==1345598516||
        db.prepare("PRAGMA user_version").get().user_version!==1)fail();
      db.exec("BEGIN IMMEDIATE");began=true;
      const rows=db.prepare("SELECT generation,last_seen FROM meta").all();
      const now=clock();
      if(rows.length!==1||rows[0].generation!==pin.generation||!Number.isSafeInteger(now)||now<rows[0].last_seen)fail();
      const count=t=>db.prepare("SELECT count(*) AS n FROM "+t).get().n;
      if(count("leases")>MAX_ACTIVE||count("admissions")>MAX_REQUESTS||count("egress")>MAX_EGRESS)fail();
      db.prepare("UPDATE meta SET last_seen=?").run(now);
      for(const t of ["admissions","egress"])db.prepare("DELETE FROM "+t+" WHERE at<=?").run(now-WINDOW);
      const result=fn(db,now,count);
      check();db.exec("COMMIT");began=false;check();
      return result;
    }catch(e){if(began)try{db.exec("ROLLBACK");}catch{};throw e;}
    finally{db.close();}
  }
  return Object.freeze({
    admit(){return tx((db,now,count)=>{
      if(count("leases")>=MAX_ACTIVE||count("admissions")>=MAX_REQUESTS)return null;
      const id=randomUUID();
      db.prepare("INSERT INTO leases VALUES(?,0)").run(id);
      db.prepare("INSERT INTO admissions VALUES(?,?)").run(id,now);return id;
    });},
    reserveEgress(id){return tx((db,now,count)=>{
      const row=db.prepare("SELECT egress FROM leases WHERE id=?").get(id);
      if(!row||row.egress>=2||count("egress")>=MAX_EGRESS)return false;
      db.prepare("UPDATE leases SET egress=egress+1 WHERE id=?").run(id);
      db.prepare("INSERT INTO egress VALUES(?,?)").run(randomUUID(),now);return true;
    });},
    release(id){return tx(db=>db.prepare("DELETE FROM leases WHERE id=?").run(id).changes===1);},
    snapshot(){return tx((db,now,count)=>({active:count("leases"),admitted:count("admissions"),egress:count("egress")}));}
  });
}
