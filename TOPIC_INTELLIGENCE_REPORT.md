# Voice Coach topic intelligence

## Audit and scope

The client already sent a topic. The socket left conversation state at Daily Life, the prompt ignored the choice, and static greetings, a default developer profile and earlier session context could steer the conversation elsewhere. Keyword routing could also overwrite the selection on a casual mention.

The picker now sends a preset or custom text. The server acknowledges the selection, generates the opening and reports active topic changes. Explicit switches clear the old discussion history. Earlier questions and titles are compared locally for repetition. The model receives current-call context. No changes to login, interview, billing or dashboard flows.

## Real model run

Ollama qwen3.5:4b, 15 subjects including three custom questions, five Alex turns per subject (opening plus four scripted learner messages). The transcript below records all 75 replies before the final opening wording and random-mode refinements. Inputs were text, so these timings exclude transcription, speech synthesis and playback.

- Median first checked sentence 0.72 s, median full reply 1.20 s, 95th percentile full reply 2.09 s.
- 36 question marks with 0 exact duplicate questions after case and whitespace trimming. This does not measure semantic repetition.
- 68 of 75 replies contained 10 to 40 words. 0 mentioned developer, software development or programming.

## Voice and switching

The authenticated WebSocket acknowledged Cricket. ?My friend watches movies during cricket breaks? left Cricket active. ?Let's discuss movies instead? changed the topic to movies and Alex asked ?What kind of movies do you enjoy most?? A request for something interesting switched to algorithmic truth. A separate call acknowledged the full custom Mars question and discussed pressurized habitats without referring to cricket or movies. Audio bytes and caption text were checked in order using Kokoro. These switches used text input, not live Whisper recognition.

In Edge with a virtual microphone, searching for cric and selecting Cricket produced matching config and acknowledgement. Audio was measurable while captions advanced from ?Do you prefer playing cricket or? to ?Do you prefer playing cricket or watching the matches on TV?? The client sent playback ended before returning to Listening. This checks playback sequence, not phoneme alignment.

Time to first audio in seconds from server telemetry, with the 75-turn run also active, was 4.74 for Cricket, 2.77 for the casual mention, 1.55 for movies, 4.46 for random and 2.19 for Mars. Before streaming the generated opening, Cricket took 7.40 and Mars 4.35. These are single samples with different outputs. The old static greeting had no model cost. No comparable original latency distribution was captured, so a latency regression cannot be ruled out.

## Failures and residual risks

- Earlier runs produced double questions and fabricated prior opinions. Added sentence checks and tightened opening instructions. The model can still make unsupported claims. One voice run described cricket as a traffic jam with three men. A subsequent opening check produced ?Have you ever seen a player take a big shot like a six?? The subject can be implied even when explicitly requested. Environment opened on gardening. Business funding and public speaking sometimes elicited questions before useful advice.
- The first random test generated two bat subjects. A strict overlap check then exhausted retries. After filtering common words and varying the field, a fresh run produced ?Should athletes accept money to play games they don't enjoy??, ?Should families stick to old traditions or change them?? and ?Should people always choose sports over study for their future?? Two still touch sports. Keyword checks cannot guarantee conceptual variety.
- Switching uses explicit request patterns. Indirect phrasing can be missed. A fresh session was tested, not every possible reconnect path. Hindi text was generated, but Hindi pronunciation was not evaluated.

## Transcript

Times are seconds to first checked sentence and completion.

### Cricket

**Opening** (1.71 / 1.71)

Have you ever felt the thrill of watching a match from a packed stadium?

**I prefer bowling under pressure.** (0.43 / 1.2)

That's amazing! There is nothing like facing the crowd and having to bowl perfectly when everyone is watching.

**Can you give an example?** (0.88 / 1.19)

Imagine being at the top of the pitch while a famous bowler takes a wicket on full run-up. It would be such a cool moment, wouldn't it?

**That sounds interesting.** (0.53 / 1.02)

It really is special. When the crowd gets loud and everyone is focused on that one delivery, it changes everything.

**Explain that in Hindi.** (0.67 / 1.5)

वह बहुत ही खास होता है। जब भीड़ गरजती है और सब उसी डिलिवरी पर ध्यान देते हैं, तो हर कुछ बदल जाता है।

### Travel

**Opening** (0.63 / 0.97)

Traveling solo can be amazing but lonely for some. Do you prefer planning every trip carefully or leaving things to chance?

**I enjoy rail journeys through mountains.** (0.57 / 1.36)

That sounds beautiful. Watching the peaks change from green to snow while moving is like a natural movie.

**Can you give an example?** (2.34 / 2.76)

Imagine starting at a valley, then climbing past forests until the sky turns blue above the highest ridges. The train moves slowly so you can see every tiny flower by the track.

**That sounds interesting.** (0.82 / 0.82)

Do you ever get out to touch those tracks or just watch from inside?

**What is another perspective?** (1.2 / 1.42)

Some people love that slow pace to feel small, while others find it relaxing because the train handles the work so they can rest. Which side feels more right for you?

### Movies

**Opening** (0.9 / 0.9)

Have you ever seen a movie where the ending made absolutely no sense at all?

**I love mysteries with surprising endings.** (0.71 / 1.45)

That is such a great reason to watch films! Sometimes the twist makes me think the whole story was built around that one moment.

**Can you give an example?** (1.72 / 2.44)

Yes, I can. Like when a character seems innocent until they do something shocking right at the end. What did you like most about your favorite mystery film?

**That sounds interesting.** (0.76 / 1.35)

It is very exciting to have that feeling of surprise!

**What is another perspective?** (1.44 / 1.82)

Sometimes, those endings aren't mistakes but clues we didn't catch earlier. It makes us re-watch the whole film and see things differently.

### Business

**Opening** (0.79 / 1.18)

Some say business is like building a house; others think it's more like growing a garden. What do you find easier: fixing a broken thing or watching something grow?

**I want to sell handmade pottery.** (0.74 / 1.02)

That is wonderful!

**Can you give an example?** (1.49 / 1.7)

Selling one vase directly to someone who loves it, like that. It feels very personal and special.

**That sounds interesting.** (0.78 / 1.02)

It's a great way to connect with customers who truly appreciate your work. How do you plan to share your pottery?

**What is another perspective?** (1.1 / 1.29)

Some people say selling directly feels like a secret club, while others think sharing widely is like inviting everyone to the party. Which one fits your vibe better?

### Space

**Opening** (1.75 / 2.19)

I love thinking about space! If you had to visit a planet, which one would you pick and why?

**I would explore Saturn's moons.** (0.53 / 1.15)

That is a fantastic idea! Saturn’s moons are like natural laboratories.

**Can you give an example?** (0.81 / 1.18)

Tethys has huge craters that scientists study to learn about ancient impacts. Did you know some of these rocks are older than the Moon itself?

**That sounds interesting.** (0.7 / 1.0)

It really is fascinating how time works on those icy worlds.

**What is another perspective?** (0.78 / 0.81)

From an artist's view, those moons look like floating jewels in a diamond ring.

### Food

**Opening** (0.66 / 1.33)

Imagine cooking is like building a house, but with ingredients instead of bricks. If your foundation tastes great, the whole meal stands strong. What's one local dish you'd serve at a surprise dinner party?

**I like spicy street food.** (0.39 / 0.99)

That makes sense! Spicy food really wakes up the senses and makes sharing meals more fun.

**Can you give an example?** (0.56 / 0.56)

How about a tandoori chicken skewer?

**That sounds interesting.** (0.81 / 1.46)

It's perfect for street vendors because it cooks quickly in hot clay ovens. The smoky flavor makes every bite feel special without needing complex ingredients.

**What is another perspective?** (0.71 / 1.1)

Some people prefer mild food so they can enjoy long conversations without sweating. It turns a meal into a relaxing chat rather than a spicy adventure.

### Music

**Opening** (0.75 / 0.75)

If you loved music as a kid but found it boring now, what would you do?

**I enjoy acoustic guitar.** (0.42 / 0.99)

That's great! The sound of an acoustic guitar is very calming and personal.

**Can you give an example?** (0.89 / 1.12)

For example, listening to a solo fingerstyle song makes me feel like I'm in my own private concert room. Do you prefer playing along or just listening?

**That sounds interesting.** (0.77 / 1.34)

Playing alone on an acoustic guitar is often more relaxing than watching someone else perform. It feels like a quiet conversation with the music itself.

**What is another perspective?** (1.04 / 1.06)

Some people find that playing lets them connect directly with their emotions, which creates a unique personal power they don't feel just by listening.

### History

**Opening** (0.95 / 1.57)

Imagine history is like a giant library where every book tells a different story about why people built those houses in the photos today. I wonder, if you could pick one ancient place to visit just for an hour without traveling, where would you go?

**I am interested in ancient trade routes.** (0.49 / 1.33)

It sounds fascinating! Many ancient places existed because of trade routes connecting different cultures.

**Can you give an example?** (0.65 / 0.99)

The Silk Road connected China and Rome, trading silk for spices. Would you like to know about the goods people traded on it?

**That sounds interesting.** (0.63 / 1.46)

It really shows how connected we were long ago! Those routes weren't just about moving things; they shared ideas too.

**What is another perspective?** (0.98 / 1.4)

Some people also saw the Silk Road as a time when cultures sometimes clashed, not just traded with each other. It wasn't always peaceful. What do you think made it dangerous at times?

### Psychology

**Opening** (0.69 / 0.69)

Did you know psychologists once thought dreams were just random noise?

**I notice how habits shape choices.** (0.54 / 1.36)

That's really interesting. It sounds like your brain makes things easier for you by following patterns.

**Can you give an example?** (0.45 / 1.33)

Sure. Like brushing your teeth. You do it automatically, so you don't have to think about it every time. That habit shapes what you choose to do next.

**That sounds interesting.** (0.72 / 1.01)

It really shows how our routine saves energy for new ideas. Do you ever try breaking a small habit like that?

**What is another perspective?** (0.93 / 1.27)

Some psychologists say habits aren't just shortcuts, but they can also lock us into old ways of thinking. It's like wearing invisible glasses that color what we see.

### Fitness

**Opening** (0.77 / 1.02)

Imagine you just finished a 15-minute workout and felt that amazing rush of energy. How would you describe that feeling in simple English?

**Swimming helps me relax.** (0.64 / 1.2)

That is a great way to rest your body while moving it. The water supports you, so your muscles don't feel tired.

**Can you give an example?** (0.54 / 1.19)

Imagine floating on your back in calm water. You can just breathe and let the waves gently move you instead of pulling yourself up. Does that image sound peaceful to you?

**That sounds interesting.** (0.68 / 1.15)

It is very relaxing to trust the water to hold you up. Many people find it easier to focus when they are floating rather than fighting against gravity.

**What is another perspective?** (0.87 / 1.31)

Another view is that swimming requires less effort on your arms, making it perfect for recovery after hard days. You move with the water instead of against it. Does this sound helpful to you?

### Friendship

**Opening** (0.81 / 1.77)

True friendship is like a rare gem that requires patience to find, not just time spent together. If you had one friend for life who understood you perfectly, but they were strict and never let you make mistakes, would that still be the kind of deep connection many people dream of?

**Trust matters most to me.** (0.46 / 1.39)

That makes perfect sense. Without trust, even a close bond can feel weak or fragile, like sand in your hand.

**Can you give an example?** (0.95 / 1.41)

Imagine two hikers: if one always leads the way without checking the other's feelings, it's not true friendship. True friends check each other out, not to control, but to ensure safety together.

**That sounds interesting.** (0.47 / 1.14)

It really is. True friendship isn't just about sticking together; it's also about respecting each other's freedom to grow and make mistakes safely.

**What is another perspective?** (1.05 / 1.18)

Some might argue that too much strictness can actually damage trust, making people feel afraid to share their true feelings with a friend. Balance is key.

### Environment

**Opening** (0.72 / 0.72)

Did you ever feel happy when you walked through your home garden and smelled fresh flowers?

**I try to reduce plastic waste.** (0.48 / 1.02)

That is such a great step! Small changes really add up over time.

**Can you give an example?** (0.72 / 1.34)

Imagine carrying a reusable cloth bag instead of using a plastic shopping bag every time. It feels lighter and saves so many bags from the landfill. Do you have a favorite way to avoid plastic at home?

**That sounds interesting.** (0.77 / 1.61)

It's amazing how small swaps like that protect our planet without being hard work. I once thought keeping reusable bottles for days was a chore, but now it feels like part of my day.

**What is another perspective?** (1.03 / 1.16)

Some people say avoiding plastic is just about personal effort, while others believe the real solution must come from big companies making better packaging. What do you think?

### Why do people struggle to start a business?

**Opening** (0.6 / 0.83)

Imagine you have $100 and a bright idea. What happens next when the bank says no?

**I worry about finding customers.** (0.57 / 0.83)

That is actually the biggest hurdle for most entrepreneurs. Without customers, money stops coming in fast.

**Can you give an example?** (0.34 / 1.25)

Sure. Let's say you sell a new kitchen gadget. Maybe someone sees it online, likes it, and buys it right away. That is how finding the first customer works.

**That sounds interesting.** (0.72 / 0.93)

Sometimes, customers come because they trust your brand, not just the product. Does that help you feel less worried?

**What is another perspective?** (0.82 / 1.05)

Many founders say it's easier than they thought because every small sale teaches them something new. Does that change how you see finding customers?

### What would happen if humans lived on Mars?

**Opening** (0.9 / 1.24)

Living on Mars means facing extreme cold and thin air, so astronauts need pressurized suits and habitats all the time. How could we make those houses warm enough for people to sleep?

**Water would be a challenge.** (0.72 / 1.6)

That's a huge challenge because water is heavy and hard to transport from Earth. We'd likely have to recycle everything, like breath and sweat, to turn it back into drinking water.

**Can you give an example?** (0.96 / 1.53)

If you drink water on Mars, a sensor measures your breath moisture and heats it up again so you can drink it later. It's like having a personal recycling machine! Did you know most space agencies are already testing this right now?

**That sounds interesting.** (0.54 / 1.41)

That is exciting news!

**What is another perspective?** (1.09 / 1.76)

Some scientists think, instead of bringing all water from Earth, we should find ice at the Mars poles and melt it there. It would be much cheaper to build than shipping tons of water from space. What do you think about finding water on Mars?

### How can I become a better public speaker?

**Opening** (0.67 / 0.96)

Public speaking feels intimidating until you prepare well. Have you ever presented in front of a group before?

**I forget words on stage.** (0.58 / 1.55)

That happens to everyone. Focus on your message, not the script. When nervous, take a breath and smile at the audience. Try starting with a story instead of memorized words next time.

**Can you give an example?** (0.58 / 1.49)

Sure. Instead of saying "Today I will talk about climate change," try, "Did you know polar bears are losing their ice?" Then tell how that made you feel.

**That sounds interesting.** (1.44 / 2.09)

Good choice! Stories make your message stick in people's minds better than facts alone.

**What is another perspective?** (0.71 / 1.17)

Another way is to speak slowly and use gestures. It helps you think while talking and keeps the audience engaged without needing perfect words.
