# How questions in whole sentences were checked · 26 December 2026

People and agents often ask in a whole sentence: "Please help me find a server that can post to Bluesky and Mastodon at the same time". Two things changed for such questions. The package picks the telling words since 0.1.20, where it searched the first twelve before, and the website does the same. And the search weighs the words of a long question differently, by [rules that are public](https://pc.zp.ua/index/ranking/#sentences). This folder holds the questions, the answers of the old and the new way, and the grades, so that every number below can be recomputed:

```bash
node benchmarks/long-questions/score.mjs            # the numbers
node benchmarks/long-questions/score.mjs --details  # and the grades of every answer
```

No network, no packages, no key. Node.js 20 or newer.

## What was asked

40 questions, 28 in English and 12 in Ukrainian, about 40 different things: Zotero, Mars pictures, trademarks, recipes, tax. The author of the rules wrote them after the rules were finished and before seeing any answer, and asked them once. Both ways read the same catalog: 105,223 listed servers, 25 December 2026.

All answers to a question were put into one list, in an order that does not tell which way had found them, and graded by the published names and descriptions:

- 2: does the task or one of its main parts,
- 1: related, or does it only for another place or product,
- 0: beside the point.

## Results

| 40 questions, the first five answers | Before | New, asked once |
| --- | ---: | ---: |
| Useful answers, on average | 2.08 | **3.15** |
| ... of them do the task itself | 1.02 | **2.08** |
| Answers beside the point | 2.38 | **1.75** |
| Questions whose first answer was useful | 19 | **29** |
| Questions without any useful answer | 11 | **4** |

The better reading alone, with the old rules, gave 2.83 useful answers.

The gain is larger for the Ukrainian questions (1.25 → 2.58) than for the English ones (2.43 → 3.39), but they were and are the weaker ones.

## What happened after the check

Two gaps were closed. A sentence of which hardly any server knows two words is answered with servers that know one of the two most telling words. And the list of Ukrainian words, which the search translates, got about 740 more: the most used words of the catalog that no Ukrainian word led to yet. The questions helped to find both gaps, so the numbers of the published rules show what they do, not how they do on unseen questions.

| 40 questions, the first five answers | Published |
| --- | ---: |
| Useful answers, on average | 3.42 |
| ... of them do the task itself | 2.15 |
| Answers beside the point | 1.57 |
| Questions whose first answer was useful | 30 |
| Questions without any useful answer | 3 |

For names of products and short tasks see the [older check](../index-order/README.md): the new rules leave them as they were.

## What this does not show

- One reader graded, the author of the rules. The grades and the texts they rest on are in `data.json`; corrections are welcome as an issue.
- Nobody installed or ran the servers. A high place is not a recommendation and says nothing about safety, uptime or success.
- 40 questions are few: one question is worth 2.5 percentage points.
- For three questions the published rules still find nothing useful: sharpening old family photos without an upload, a rental contract under the law of New York, and proofreading a website, asked in Ukrainian.
- The live catalog is rebuilt every night, so its answers move away from these lists.
- These questions are public now. A later version needs new ones.

The names of listed servers are used only to describe the search. The scorer is under the MIT license of this repository; it gives no rights to the listings of other publishers.
