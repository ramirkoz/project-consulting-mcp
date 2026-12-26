# How the published order of the Index was checked · 25 December 2026

Since 25 December 2026 the full-text search of the Index follows an [order whose rules and weights are public](https://pc.zp.ua/index/ranking/). This folder holds the questions, the answers of the old and the new search, and the grades, so that every number below can be recomputed:

```bash
node benchmarks/index-order/score.mjs            # the numbers
node benchmarks/index-order/score.mjs --details  # and the questions that went wrong
```

No network, no packages, no key. Node.js 20 or newer.

## What was asked

Both versions searched the same data: 105,223 listed servers, 25 December 2026.

- **Products, 128 names.** The names come from the "Official Integrations" list in the reference repository `modelcontextprotocol/servers` as of 11 August 2025. The right answer is any server of that company: published from its GitHub account, its own domain or the repository named in the list. How popular a server is played no part.
- **Tasks, 70 short questions**, such as "browser automation" or "send email". The first five answers of every version were put into one alphabetical list and graded without showing which version had found them: 2 does the task, 1 is related, 0 is beside the point. The grades rest on the published names and descriptions, not on trying the servers.
- **Whole sentences, 32**, such as "find an MCP server for querying Postgres". Graded the same way.

Half of the products, picked by a hash of the name, and every second task were put aside before the rules were written: the **blind** half. It was opened once, with the rules as they were at that moment (`blindCheck` in `data.json`).

## Results on the blind half

| | Before | New order, single blind check |
| --- | ---: | ---: |
| Product names: the company's own server comes first | 57% | **91%** |
| ... is among the first five | 81% | **96%** |
| Tasks: share of the first five answers that do the task | 65% | **71%** |
| Tasks: nDCG@5 | 0.793 | **0.863** |
| Tasks: the very first answer does the task | **83%** | 77% |
| Tasks: share of the first five beside the point | **5%** | 7% |

The last two rows got worse. Public use counts for much in a task, so a well-known server that is only related can stand first: for "security scanning" it was a proxy for MCP servers.

## What happened after the blind check

The rules for long questions were changed afterwards, because whole sentences did badly: the old search found nothing at all for 13 of the 32. The sentences were used while writing these rules, so their numbers show what the rules do, not how they do on unseen sentences.

| 32 whole sentences | Before | At the blind check | Published |
| --- | ---: | ---: | ---: |
| Share of the first five answers that do the task | 34% | 58% | **66%** |
| Share of the first five beside the point | **8%** | 21% | 13% |
| Questions without any answer | 13 | 0 | 0 |

Two rules came last. A word that stands in no listing is left out when other words remain; this changed the list of one product in the development half ("ibm wxflows") and none of the numbers. Questions about MCP servers themselves, such as "find MCP servers by task", are answered with servers that find, list or compare them; none of the questions here is of that kind.

The blind half was then run again only to see that nothing broke: the tasks gave the same numbers, and of the products one name less stood in the first five (94%).

On the half used for development, the published order puts the company's own server first for 85% of the names (52% before), and 81% of the first five answers do the task (69% before).

## Since 26 December 2026: a second version

The order got a second version, `pcdf-p48-order-v2`, for [questions in whole sentences](../long-questions/README.md). Product names and short tasks were to stay as they were. On a later build of the same catalog both orders put the company's own server at the same place for all 128 names, and give the same five answers for 69 of the 70 tasks; the list for "home assistant" changed without a change of its grades.

Of the 32 sentences 22 have another list than in the table above, two of them because of the later catalog. The answers new in it were graded like the others.

| 32 whole sentences | First version | Second version |
| --- | ---: | ---: |
| Share of the first five answers that do the task | 66% | **69%** |
| Share of the first five beside the point | 13% | **9%** |
| nDCG@5 | 0.795 | **0.823** |

The rules of the second version were written with these questions at hand, so this table is no test of it. Its test is in the folder [long-questions](../long-questions/README.md).

## What this does not show

- One reader graded, the author of the rules. The grades are in `data.json`; corrections are welcome as an issue.
- Nobody installed or ran the servers. A high place is not a recommendation and says nothing about safety, uptime or success.
- The questions are in English, and there are few of them: one task is worth about 3 percentage points in a half.
- The live search reads a catalog that is rebuilt every night, so its answers move away from these lists.
- These questions are public now. A later version needs new ones.

The names of listed servers and companies are used only to describe the search. The scorer is under the MIT license of this repository; it gives no rights to the listings of other publishers.
