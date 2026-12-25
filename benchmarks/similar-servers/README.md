# How "servers like this one" was checked · 25 December 2026

Since version 0.1.19 `index_similar_servers` compares the listing of one server with the whole nightly catalog, by [rules whose weights are public](https://pc.zp.ua/index/ranking/#similar). This folder holds the servers that were asked about, the answers of the old and the new way, and the grades, so that every number below can be recomputed:

```bash
node benchmarks/similar-servers/score.mjs            # the numbers
node benchmarks/similar-servers/score.mjs --details  # and the grades of every answer
```

No network, no packages, no key. Node.js 20 or newer.

## What was asked

Both ways read the same catalog: 105,223 listed servers, 25 December 2026. For each of 54 servers they were asked for up to eight others.

- **24 servers of known companies**, from the "Official Integrations" list in the reference repository `modelcontextprotocol/servers`.
- **16 of the 3,000 listings with the widest public use.**
- **14 of all other listings.**

A hash of the name picked them, before anybody had seen a result. Publishers of very many servers (more than 30 in the second group, 300 in the third) were left out.

All answers for one server were put into one list, in an order that does not tell which way had found them, and graded by the published names and descriptions: 2 does the same job, 1 is partly useful or a neighbour, 0 is something else. Every second server was put aside until the rules were written: the **blind** half. It was opened once, with the rules as they were at that moment (`blindCheck` in `data.json`).

## Results on the blind half

| For one server, on average | Before | New rules, single blind check |
| --- | ---: | ---: |
| Answers that do the same job | 1.67 | **2.85** |
| Answers at least partly useful | 3.00 | **4.85** |
| Answers about something else | **2.78** | 3.15 |
| Servers of 27 whose first answer was useful | 16 | **22** |

The third row got worse: the new rules always gave eight answers, also when little in the catalog was alike.

## What happened after the blind check

Weak matches are left out since then, and the bonus for every further word in common is a little smaller. The blind half helped to decide this, so the numbers of the published rules show what they do, not how they do on unseen servers.

| All 54 servers, on average | Before | Published |
| --- | ---: | ---: |
| Answers that do the same job | 1.85 | **3.09** |
| Answers at least partly useful | 3.39 | **5.17** |
| Answers about something else | 2.76 | **1.80** |
| Servers of 54 whose first answer was useful | 36 | **49** |
| Servers of 54 without any useful answer | 11 | **3** |

On the blind half alone the published rules give 4.78 useful answers and 1.85 about something else.

Every answer says whether the listing is `close` or only `related`. Of 160 close answers 91% were useful and 64% do the same job; of 216 related ones 62% were useful and 30% do the same job.

## What this does not show

- One reader graded, the author of the rules. The grades are in `data.json`; corrections are welcome as an issue.
- The texts of publishers were compared, not the servers. Nobody has tried whether one of them can replace another.
- 54 servers are few: one server is worth about 2 percentage points.
- A server whose listing says little, or that is the only one of its kind, still gets weak answers or none.
- The live catalog is rebuilt every night, so its answers move away from these lists.
- These servers are public now. A later version needs new ones.

The names of listed servers and companies are used only to describe the comparison. The scorer is under the MIT license of this repository; it gives no rights to the listings of other publishers.
