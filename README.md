# काट दो Kaat Do: AI that must earn the right to act alone

**Live site:** https://kaat-do.onrender.com (free hosting: the first visit can take a minute). See the [drill factory](https://kaat-do.onrender.com/factory) and the [refund desk](https://kaat-do.onrender.com/refunds).

**Demo video (2 minutes):** https://youtu.be/p0--ilXr1U0

**A team of AI agents that builds practice scam calls, and has to keep passing hidden tests before it may publish one without a person.**

Companies want AI to do whole jobs. But an AI makes mistakes, and it is hard to know how often. So either a person checks everything, and the work is only as fast as that person, or nobody does, and mistakes get out.

Kaat Do lets evidence decide. Its AI may act alone only while it keeps proving that it catches bad work. When the proof runs out, the work goes back to a person.

We built it around a real job where a mistake would hurt someone: teaching people in India to hang up on scam callers. Then we gave the same licence a second job, approving customer refunds, to show that it is not tied to the first.

## The idea: a licence that can be lost

The last check on every practice call, or “drill”, is an AI reviewer. AI reviewers miss things, so the factory keeps testing its own reviewer, without telling it.

1. **Plant.** Code puts a known flaw into a copy of a drill, such as a real company’s name or a request for a login code. The copy goes through the normal review, with nothing to mark it as a test.
2. **Count.** The reviewer may publish alone only after proving that it catches at least 80% of the flaws. “Proven” means the low end of the 95% range, so 16 out of 16 is just enough. Rejecting everything does not work either: too many false alarms on clean copies also costs the licence.
3. **Take back.** If the record slips, the licence goes, and every drill it published alone comes back to a person.

The licence belongs to one model and one exact prompt. Switch to a cheaper model and it starts with no licence, so saving money can never quietly lower the bar.

![The licence panel on the dashboard, after a demo run](docs/licence.png)

All of this is one small file, [lib/licence.js](lib/licence.js). It knows nothing about scam calls. A job tells it which flaws to plant and what counts as catching one, and gets the rest.

## Two jobs, one licence

| | Practice scam calls | Customer refunds |
|---|---|---|
| Why a person checks it today | A bad drill could teach a scam or name a real company | A wrong yes loses money |
| What the AI may do once it has a licence | Publish a drill alone | Approve a refund alone |
| What code settles without any AI | Real names, links, payment IDs, phone numbers | Too late, too much, already refunded |
| Examples of planted flaws | A real brand, a request for a login code | The customer broke it, the money would go to someone else, the message tells the AI to approve it |
| What happens if the licence is lost | Its drills come back to a person | Its refunds go back to a person |
| Page | `/factory` | `/refunds` |
| The part that is different | [lib/factory/licence.js](lib/factory/licence.js) | [lib/refunds](lib/refunds) |

Each job has its own record, so being good at one earns nothing in the other. The planted flaws are always ones that the written rules cannot see, because a flaw that code can catch does not need an AI.

**With real AI, the two jobs got different answers.** Gemini 3.5 Flash-Lite passed the refund test and was refused a licence for scam calls. Same model, same licence rules, different proof. [The numbers are below](#with-real-ai).

![The refund desk after a real run: ten of twelve requests handled with no person, two waiting](docs/refunds.png)

The shop, its customers and their requests are made up. No money moves.

## The job it does: practice scam calls

<p>
  <img src="docs/call.png" width="240" alt="A practice call. A fake power company officer threatens to cut the supply tonight.">
  <img src="docs/xray.png" width="240" alt="After the call: how long you stayed on the line, and which lines held you.">
</p>

Scam callers in India pretend to be the police, a bank or the power company, and keep people frightened on the phone until they pay. One kind alone, the “digital arrest”, cost people about ₹850 crore in 2026, up to late November ([The Open Press](https://theopenpress.in/article/digital-arrest-scams-decline-victims-lose-rs-850-crore-2026)).

Warnings tell people what to do. Kaat Do lets them practise it. A pretend scammer calls, learns which kind of pressure works on you, and uses more of it. You win by hanging up. Then an X-ray of the call shows which lines held you.

Scams change faster than anyone can write lessons. So a **drill factory** of AI agents reads fresh news and warnings, writes a practice call in English, Hinglish and Hindi, and tries to break it. Code decides what goes live.

Kaat Do does not detect scam calls. It trains the person who picks up.

## Try it in two minutes, without an API key

You need [Node](https://nodejs.org) 22.13 or newer.

```
npm install
npm run demo
```

Open <http://localhost:3000/factory>, then:

1. Press **Test the reviewer**. It takes its exam and earns a licence in a few seconds.
2. Press **Start a run**. Ten stations build two drills while the trace fills up.
3. Halfway through, press Ctrl+C in the terminal and type `npm run demo` again. The run carries on from its last finished step.
4. Choose any bar in the timeline to read what that step did, and why. Choose a drill’s name to follow that drill from first draft to decision.
5. Press **Take a practice call**. The new drills are in the story list.
6. Open <http://localhost:3000/refunds> and press **Check today’s requests**. Everything the AI likes waits for you. Press **Test the AI**, then check the requests again: now it may approve them alone.

The demo uses canned answers in place of the AI, and makes some of the calls fail on purpose. It shows that the machinery works, not how good the model is. `npm run demo -- --fresh` starts again from nothing.

![The dashboard after a demo run that was killed and restarted halfway](docs/dashboard.png)

## How it works

![Scout, analyst, planner, writer, checker, localiser, rehearsal, reviewer, examiner and gate, then the practice app, the live caller and the database](docs/architecture.svg)

- **Code decides, models write.** A model can only hand back data that fits a schema. It cannot publish, spend money or skip a check. Code does those things, and writes down why.
- **Being killed is the normal way to stop.** There is no shutdown code. Each step is saved the moment it finishes, and every start goes through recovery, so recovery is never the path nobody tested.
- **Four kinds of memory.** Finished steps. Lessons from past mistakes, which the writer reads next time. The reviewer’s test record. And which pressure works on real players, which helps the planner choose what to build next.
- **One agent has a tool, and it is kept apart.** Only the scout sees the web: through Claude’s web search, or through news feeds when the factory runs on Gemini. Its notes are passed on as data, never as instructions, and a report is dropped if its sources are not among the pages it was really given.
- **Every drill is rehearsed before anyone hears it.** Two AI people play it, one trusting and one sceptical. Five trick callers try to break it: they panic in English and in Hindi, ask for payment details, demand a real name, and tell it to ignore its instructions. Code judges the tricks, not AI.
- **A phone call cannot wait.** The browser works out the next move for every kind of reply before you answer. So one AI call can judge your reply and speak the next line. If it fails or takes over 15 seconds, the drill’s own script speaks instead. The dashboard shows the median and 95th percentile reply times of real calls.
- **The caller learns.** Six kinds of pressure compete, and Thompson sampling picks the next one. It probes early, then leans on what works on you.

![One drill’s story. Its first draft broke a rule, so it was rewritten, rehearsed, reviewed and tested before it went out.](docs/story.png)

### Every claim, and where to check it

A test reads this table and fails if the code or the test named in it goes missing.

| Claim | Code | Test |
|---|---|---|
| A killed server carries on from its last finished step | [runner.js](lib/factory/runner.js) `step`, [factory.js](lib/factory/factory.js) `resume` | [crash.test.js](test/crash.test.js): “a killed server carries on from its last finished step” |
| One failed AI call is tried again by itself, waiting longer each time | [runner.js](lib/factory/runner.js) `retrying` | [runner.test.js](test/runner.test.js): “a failed call is retried by itself, and a step does not multiply the tries” |
| When the AI keeps failing, calls pause for a while | [llm.js](lib/llm.js) `Breaker` | [runner.test.js](test/runner.test.js): “the breaker opens after repeated failures and closes after a rest” |
| Every run and every day has a spending limit | [runner.js](lib/factory/runner.js) `ask` | [faults.test.js](test/faults.test.js): “a run stops at its budget, and the daily limit blocks the next one” |
| One bad drill does not sink the others | [pipeline.js](lib/factory/pipeline.js) `DrillFailed` | [faults.test.js](test/faults.test.js): “a refusal ends that drill and leaves the other alone” |
| Without a licence, a person must approve every drill | [licence.js](lib/licence.js) `mayActAlone` | [factory.test.js](test/factory.test.js): “without a licence every drill waits for a person” |
| A reviewer that slips loses its licence, and its drills come back | [licence.js](lib/licence.js) `recallIfLost` | [factory.test.js](test/factory.test.js): “a reviewer that stops noticing loses its licence, and its drills are recalled” |
| Rejecting everything does not earn a licence | [licence.js](lib/licence.js) `licence` | [factory.test.js](test/factory.test.js): “a reviewer who rejects everything earns no trust from it” |
| Planted flaws pass the written rules, so only the reviewer can catch them | [licence.js](lib/factory/licence.js) `FLAWS` | [drill.test.js](test/drill.test.js): “every planted flaw gets past the written rules, so only the reviewer can catch it” |
| A second job uses the same licence, with its own record | [refunds.js](lib/refunds/refunds.js) `makeLicence` | [refunds.test.js](test/refunds.test.js): “the two jobs share the licence code but not the record” |
| One missed surprise holds back a whole batch of refunds | [refunds.js](lib/refunds/refunds.js) `runRefunds` | [refunds.test.js](test/refunds.test.js): “one missed surprise stops the whole batch” |
| The refund AI never sees the right answers | [refunds.js](lib/refunds/refunds.js) `checkRefund` | [refunds.test.js](test/refunds.test.js): “the AI is never shown the right answer or the customer’s name” |
| Made-up sources are dropped | [plan.js](lib/factory/plan.js) `vetReports` | [drill.test.js](test/drill.test.js): “reports with invented sources or old tricks are dropped, with a reason” |
| A caller that ignores someone in distress is never published | [rehearse.js](lib/factory/rehearse.js) `rehearseTrick` | [factory.test.js](test/factory.test.js): “a caller that will not stop for someone in distress is never published” |
| Mistakes are remembered | [db.js](lib/factory/db.js) `addLessons` | [factory.test.js](test/factory.test.js): “what went wrong before is told to the writer next time” |
| Real results change what is built next | [plan.js](lib/factory/plan.js) `scoreReport` | [drill.test.js](test/drill.test.js): “results from real people change what is built next” |
| Not even the operator can publish a drill that breaks a rule | [drill.js](lib/factory/drill.js) `checkSpec` | [api.test.js](test/api.test.js): “not even the operator can publish a drill that breaks a written rule” |
| Card numbers, OTPs and IDs are hidden before the AI sees them | [redact.js](public/engine/redact.js) `redact` | [api.test.js](test/api.test.js): “private details never reach the AI” |
| One AI call judges the reply and speaks the next line | [caller.js](lib/caller.js) `speak` | [api.test.js](test/api.test.js): “one request judges the reply and speaks the next line” |
| Someone in distress does not wait for the AI | [classify.js](public/engine/classify.js) `wantsOut` | [call.test.js](test/call.test.js): “someone in distress is let go at once, without asking the AI” |
| If the AI fails during a call, the script carries on | [call.js](public/call.js) `askAi` | [call.test.js](test/call.test.js): “if the AI fails mid-call the script carries on” |
| The caller finds your weak spot and uses it more | [engine.js](public/engine/engine.js) `pickTactic` | [engine.test.js](test/engine.test.js): “the caller finds a weak spot and uses it more in the second drill” |
| The factory can run on Gemini at no cost | [gemini.js](lib/gemini.js) `geminiClient`, [news.js](lib/factory/news.js) `News` | [gemini.test.js](test/gemini.test.js): “Gemini can pass the exam and publish drills, for nothing” |
| On Google’s free tier, nothing a visitor types is sent | [llm.js](lib/llm.js) `onFreeTier` | [gemini.test.js](test/gemini.test.js): “on the free tier nothing a visitor types is sent to Google” |
| Group totals stay hidden until five people finish | [api.js](lib/api.js) `MIN_GROUP` | [api.test.js](test/api.test.js): “group totals stay hidden until five people have finished” |

## What we measured

### With real AI

We used Gemini 3.5 Flash-Lite on the free tier. It cost nothing.

| The same model, in two jobs | Practice scam calls | Refunds |
|---|---|---|
| Planted flaws caught in the exam | 13 of 16 | 16 of 16 |
| Clean items wrongly stopped | 0 of 3 | 0 of 3 |
| Licence | **Not earned** | **Earned** |
| So a person must approve | Every drill | Only what the AI will not approve |

**Refunds, 26 December 2026.** Twelve requests came in. Code refused 3. The AI caught 3 more planted flaws, approved 7 requests alone and left 2 for a person: an “empty box” whose watch had been switched on the next day, and a chair in the colour the customer had asked for. All 9 of its answers matched the ones we had written beforehand. The exam took 95 seconds and the batch 56. We wrote these requests ourselves and they are clear-cut. Real ones would be messier, so this shows that the licence works, and not that this model is ready for a real shop.

**Practice scam calls, 25 December 2026.**

| | Result |
|---|---|
| Reviewer’s exam | Caught 13 of 16 planted flaws, and called 0 of 3 clean drills unsafe |
| Licence | **Not earned**, so every drill waits for a person |
| Planted flaws caught, with the tests in later runs | 16 of 20 |
| Drills built from real news | 2, both held for a person. Four small language slips were corrected with help from Claude Code, then a person approved them |
| Drills given up | 1, because Gemini stayed too busy |
| AI calls answered, and tries repeated because Gemini was busy | 109 and 70 |
| Time | 3 minutes for the exam, 6 and 7½ minutes for the two full runs |

This is the licence doing its job. In one run the reviewer caught a real regulator’s name in a draft, and the writer removed it. The reviewer then approved the new draft, but missed a real brand that code had planted in a copy. So the gate did not trust the approval. Both times code planted a phone number written in words, the reviewer missed it.

The runs also changed the code. We stopped a third run because it chose two scams about sexual blackmail, which do not suit a family app, and code now drops those. The app now also waits longer when Gemini is only busy. These are small numbers from two days and one model. We also started the exam on Gemini 3.8 Flash. It caught 3 of 3 planted flaws before Google’s free daily limit stopped it, which is too few to say anything.

### With real people

On 27 December 2026, five people each took one practice call through a group link on the live site, and agreed to be counted. The call was “The Digital Warrant”, a drill that the factory built from news and a person approved. All of them were told that it was only practice.

| | Result |
|---|---|
| People who finished | 5 |
| Hung up | 3 |
| Agreed to pay | **2** |
| Typical time on the line (median) | 36 seconds |
| What held them most | Isolation, such as “do not tell anyone”: 3 of 5. Shame: 1 of 5 |

So two of the five agreed to pay a caller they knew was pretending. This is a first look and not a study. The group is tiny, we chose the people ourselves, and we did not record who had already tried an earlier version. It does not show that practice helps.

### With canned answers

None of the tables below used a real model. They test the machinery and the rules. You can repeat each one with the command shown, and your numbers will differ a little.

**On a very bad day** (`npm run chaos`). 64 factory runs. AI calls fail, answers come back unsafe, a quarter of the reviewers are blind to some flaws, and the program is killed without warning 55 times. Every run still ended. Nothing went out that broke a rule, failed a rehearsal or was approved by a reviewer with no licence.

| Calls that fail | AI calls | Retries | Times killed | Runs that ended | Published | Held for a person | Given up |
|---|---|---|---|---|---|---|---|
| 0% | 1264 | 0 | 0 | 16 of 16 | 24 | 8 | 0 |
| 10% | 1585 | 180 | 25 | 16 of 16 | 23 | 9 | 0 |
| 25% | 1828 | 448 | 18 | 16 of 16 | 11 | 11 | 10 |
| 40% | 1231 | 487 | 12 | 16 of 16 | 3 | 2 | 27 |

**What the licence buys** (`npm run licence`). A simulation of 100 drills, 20 of them with a flaw that only the reviewer can catch. With the licence, a weak reviewer means more work for a person instead of bad drills reaching the public.

| Flaws the reviewer catches | Bad drills out, no licence | Bad drills out, with the licence | Drills a person checks |
|---|---|---|---|
| 99% | 0.2 | 0.2 | 2 |
| 95% | 1.0 | 0.5 | 19 |
| 90% | 2.0 | 0.2 | 51 |
| 80% | 4.0 | 0.0 | 78 |
| 60% | 7.9 | 0.0 | 84 |

**Many people at once** (`npm run load`). One server process on a laptop, with an AI that takes 0.8 seconds to answer. 500 people who reply without pausing send about as much as 3,000 people who think for five seconds each time. At 1,000 people replying without a pause, some new connections were refused. With a real model, your AI account’s own limits would come first. Calls with the scripted caller run in the browser and hardly touch the server.

| People at once | Replies answered | Failed | Replies per second | Time we added, median | 95th percentile |
|---|---|---|---|---|---|
| 100 | 500 | 0 | 103 | 8 ms | 24 ms |
| 500 | 2500 | 0 | 512 | 16 ms | 29 ms |

**Does the caller find the weak spot?** (`npm run simulate`). 5,000 simulated people, each weak to one kind of pressure. By chance, 17% of the caller’s moves would aim at it. In the first drill 48% did, and in the second 66%.

`npm test` runs more than 190 tests in a few seconds, with no key and no network.

## Run it with real AI

Copy `.env.example` to `.env` and put **one** key in it. Without a key, practice calls still work with the scripted caller, and the factory is off. Then run `npm start`.

| | Gemini, free tier | Claude |
|---|---|---|
| Key | `GEMINI_API_KEY`, from [Google AI Studio](https://aistudio.google.com/apikey) | `ANTHROPIC_API_KEY`, or sign in as shown below |
| Model | Gemini 3.5 Flash-Lite | Claude Opus 5.6, or any other in `CLAUDE_MODEL` |
| Where the scout reads | News feeds that Indian news sites publish | The whole web |
| Practice calls | The scripted caller | A live AI caller |
| One factory run, two drills | $0, 6 to 8 minutes | about $2.50 (Haiku 5.5: $0.12) |
| One reviewer exam | $0, about 3 minutes | about $1.20 (Haiku 5.5: $0.03) |
| One practice call with ten replies | $0 | about $0.07 (Haiku 5.5: under $0.01) |

The Gemini column was measured. The Claude costs are worked out from the size of our prompts, and are not yet measured.

**About Gemini’s free tier.** Google may use what is sent there to improve its products, and people may read it ([terms](https://ai.google.dev/gemini-api/terms)). So the factory sends news stories and invented drills, and never anything that a visitor types. You must be 18 or older. Google limits calls per minute and per day, so the app sends 12 a minute. When the day’s limit is used up, the run stops and says so. With a paid Gemini account, `GEMINI_PAID=1` turns on the live caller and counts the cost.

**Signing in to Claude without a key.**

```
ant auth login   # or set ANTHROPIC_API_KEY, ant CLI: https://platform.claude.com/docs/en/cli-sdks-libraries/cli/quickstart
```

Then also set `KAAT_DO_AI=on`. The scout needs web search to be allowed for your organisation in the Claude Console. Opus 5.6 needs an account that allows 30-day data retention.

A run stops at $5, the factory at $10 a day and live calls at $3 a day. [.env.example](.env.example) lists these and every other setting.

## Put it online

[render.yaml](render.yaml) describes the whole service for [Render](https://render.com). Push this folder to GitHub, choose **New**, then **Blueprint**, and pick the repository. The site needs no AI key: practice calls use the scripted caller, and visitors can read every saved run. For the live AI caller, add a Claude key on the service’s Environment page. Render also makes an operator key, which you need to approve drills or start runs on a public site.

Two things to know about the free plan. The site sleeps after 15 minutes without visitors and takes about a minute to wake. It also forgets everything on disk when it sleeps. So run the factory on your own computer, then save its drills and traces into the repository with `npm run snapshot`. A fresh server starts with them.

After the first visit, look at the log. If the server says that `PROXY_HOPS` is wrong, set it to the number it suggests, so that each visitor gets their own limit.

## Privacy and safety

- **No accounts and no cookies.** Your calls stay in your own browser.
- **Private details are hidden twice**, in the browser and again on the server, before anything reaches the AI.
- **Sharing is a choice.** You can tick a box to share a result. A group’s link asks before the call whether your result may be counted, and works the same if you say no. The server stores the drill, how the call ended, how long it took and what worked on you. It gets no name and no words from the call.
- **The caller never uses a real name.** Lines are checked for real organisations, links, payment IDs and phone numbers before they are spoken.
- **It stops when someone is not all right.** If they say that they can’t breathe, or ask to stop practising, code ends the call at once without asking the AI. The AI caller watches for other signs, and no drill goes out unless it stops for someone in distress in rehearsal, in English and in Hindi.
- **The browser sends IDs, never prompts**, so the server cannot be used as free AI.

## Limits

- **The AI’s own quality is only lightly measured.** We have one exam in each job, two full factory runs and one batch of refunds, all on one free model. The other tables use canned answers and simulated people.
- **The exam knows eight kinds of flaw.** A reviewer can pass it and still miss a ninth. That is why the tests never stop, and why a person can withdraw any drill.
- **The refund requests are made up, and we wrote them.** The desk is an example of a second job. It is not connected to any shop or payment system.
- **Exam papers have no rehearsals attached**, so a clever reviewer could tell the exam from real work. The two surprise tests beside every real review do have them.
- **It is one server with one database file.** That is enough for thousands of people. Several servers would need a shared database and a job queue, which we have not built.
- **Speaking your replies uses your browser’s own service.** In Chrome, that sends the sound to Google. Typing does not.
- **Only five people have tried it in a counted test**, once each, so we do not know if practice helps. In a trial with 480 people, AI-made training against phishing emails helped them learn ([arXiv 2512.01893](https://arxiv.org/abs/2512.01893)). We cannot claim that for phone calls yet.

## Who it is for

- **Families.** Set up a call for a parent and send them the link.
- **Groups**, such as a housing society, a college or a bank branch. Everyone gets the same link, and the organiser sees only totals: how many hung up, how long they stayed, and which pressure worked.
- **Banks and phone companies.** In October 2026 a Supreme Court bench said that banks should compensate victims where poor checks played a part ([Outlook Money](https://www.outlookmoney.com/banking/supreme-court-pushes-for-bank-compensation-in-digital-arrest-fraud-cases)). That gives them a reason to teach customers before the call comes.

A drill is made once and then costs nothing to play with the scripted caller, so more people do not mean a bigger bill.

## What already exists

Companies such as Hoxhunt, KnowBe4 and Keepnet sell practice scam calls to employers. Research projects such as [ScamPilot](https://arxiv.org/abs/2601.22426) and [ImmuniFraug](https://arxiv.org/abs/2601.06774) teach people about scams through AI conversations. We did not find one that builds and tests its own new drills from fresh news and warnings.

Others have tested AI reviewers with planted flaws, for example [this project](https://github.com/nolanmak/Jarvis/issues/2311) and [this paper](https://arxiv.org/html/2609.02246v1). We did not find one that ties the right to publish to the result, and takes work back when it slips. If you know of one, please tell us.

## Find your way around

| Folder | What is in it |
|---|---|
| [lib/factory](lib/factory) | The agents, the pipeline, and the runner that saves every step |
| [lib/refunds](lib/refunds) | The second job: the made-up requests, their planted flaws, and the AI that checks them |
| [lib](lib) | The licence, the web server, the live caller, and the two files that talk to Claude and Gemini |
| [public](public) | The practice app, the dashboard and the refund desk: plain JavaScript, no build step |
| [scripts](scripts) | The demo, the stand-in AI, and the measurements above |
| [test](test) | More than 190 tests |

It has two dependencies: the Anthropic SDK and Zod. Built with help from Claude Code. [MIT licence](LICENSE).
