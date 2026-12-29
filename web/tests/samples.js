// Built-in examples, written for this demo. Not messages from real people.
globalThis.CyphersteadSamples = (() => {
  const set = (id, name, groups, tryText) => ({ id, name, try: tryText, examples: Object.entries(groups).flatMap(([label, t]) => t.trim().split('\n').map(text => ({ text: text.trim(), label }))) });
  return [
set('scam', 'Scam detector', { scam: `
Congratulations! You won a $1000 gift card. Click here to claim your prize now
Your account has been suspended. Verify your password at http://secure-login.example
URGENT: your package is on hold, pay a small fee to release it today
Send 0.1 ETH and receive 1 ETH back, limited giveaway
You have been selected for a cash prize, reply with your bank details
Final notice: your bank account will be closed unless you confirm your PIN
Earn $500 per day from home, no experience needed, message us now
Connect your wallet to claim the free airdrop before midnight
Your card was charged $899. Call this number immediately to cancel
We noticed unusual activity, confirm your identity with this link
Double your crypto in 24 hours, guaranteed profit
Act now! Only 3 spots left to claim your free iPhone
Hi mum, I lost my phone, please send money to this new number
Tax refund waiting: enter your card number to receive $640
Your password expires today, click the link to keep your account
Exclusive investment, guaranteed returns of 30% every week
Claim your lottery winnings by paying the processing fee first
Share your seed phrase so support can restore your wallet
You are pre approved for a loan, send a deposit to unlock the money
Your streaming account is locked, update your payment details now
Free tokens for the first 100 wallets, connect and sign now
This is your boss, buy gift cards and send me the codes urgently
Warning: virus detected, download this tool immediately
Confirm your delivery address and pay $2 to receive your parcel
Your social media will be deleted in 24 hours unless you verify here
Get rich fast with this secret trading bot, limited offer
Dear customer, reply with the code we sent to secure your account
Win a free holiday! Just enter your credit card to confirm
Your inheritance of $2 million is ready, send your bank details
Last chance to claim your reward, the link expires in one hour`, safe: `
Are we still on for lunch tomorrow at noon?
The meeting moved to 3pm, same room as last week
Thanks for your help yesterday, the slides looked great
Can you pick up some milk on your way home?
Your appointment is confirmed for Monday at 10
I pushed the fix, could you review it when you have time?
Happy birthday! Hope you have a lovely day
Dinner at our place on Saturday, bring the kids
The train is late, I will be there in 20 minutes
Here are the notes from class, chapter 4 is on the test
Your order has shipped and should arrive on Thursday
Do you want to watch the game together tonight?
I finished the book you lent me, it was really good
Reminder: the library closes early this Friday
The plumber is coming between 9 and 11 in the morning
Let me know when you land, I can drive you home
Mum says hi and asks if you got the photos
Could you send me the recipe for that soup?
We changed the wifi name, the password is on the fridge
Great run today, same time next week?
The report is ready, I left a printed copy on your desk
Please water the plants while we are away
School starts at 8 tomorrow because of the exam
I will call you after work, nothing urgent
Your table for four is booked for 7 in the evening
The team agreed on the blue version of the logo
Can we move our call to Wednesday afternoon?
I found your keys, they were under the sofa
The weather looks nice, shall we go for a walk?
Thank you for coming, it was good to see everyone` }, 'Your parcel is waiting. Pay $3 now to claim it.'),
set('mood', 'Message mood', { happy: `
I love this, it made my whole day
What a wonderful surprise, thank you so much
Best coffee I have had in years
The new update is fantastic and so fast
We had an amazing time at the beach
I am so proud of what we built together
This is exactly what I wanted, perfect
The staff were kind and really helpful
Great news, I got the job!
Beautiful work, I smiled the entire time
Everything arrived early and looks lovely
Such a fun evening, let's do it again soon
I feel great after that run
The food was delicious and the service excellent
Really happy with how this turned out
You made this so easy, thank you
Awesome concert, the band was brilliant
My daughter loves her new bike
Finally finished it and I feel amazing
This song is beautiful, I keep playing it
A lovely place with the nicest people
So glad we met, today was perfect
The view was stunning and the room was lovely
It works great, best purchase this year
I am so happy with this, thank you
We love the new design, it looks beautiful
Great service and very kind staff
What a perfect day, I feel so lucky
Amazing work from the whole team
I love how fast and easy it is
Thank you, that was really helpful
The hotel was lovely and very clean
So happy to see you again
It was a great trip and the weather was perfect
Fantastic food, we will come back soon
I am glad it works so well
Wonderful people, wonderful evening
Excellent quality, I love it
This made me smile today
I feel happy and calm this morning
Really great support, they fixed it quickly
The kids had so much fun
Best gift ever, thank you
I enjoyed every minute of the film
Beautiful place, friendly people
We are so excited about the good news
Everything went well and I am very happy
I love my new job, the team is great`, upset: `
I am so tired of this, nothing works
Terrible service, we waited two hours
This is the worst update so far
I feel awful and I want to go home
The food was cold and the waiter was rude
It broke after one day, what a waste of money
I am really disappointed with the result
Nobody answered my messages, so frustrating
The room was dirty and smelled bad
I hate how slow this has become
Worst trip ever, everything went wrong
I am angry that you never told me
My order is missing and nobody cares
This is a boring and horrible film
I failed the exam and I feel terrible
It keeps crashing, I lost all my work
So sad to hear the shop is closing
The noise is awful, I could not sleep
They ignored us and then lied about it
I regret buying this, it is useless
What a disaster, we missed the flight
The package arrived broken and late
I am upset about the way they treated her
This is painful to use and full of bugs
I am so angry about this service
We hate the new design, it looks terrible
Awful service and very rude staff
What a horrible day, I feel so sad
Terrible work, full of mistakes
I hate how hard and slow it is
Nobody helped me, that was really bad
The hotel was dirty and very loud
So disappointed with you again
It was a bad trip and everything was late
Horrible food, we will never come back
I am upset that it never works
Rude people, awful evening
Poor quality, it broke at once
This ruined my day
I feel sad and tired this morning
Really bad support, they ignored me for weeks
The kids were bored and upset
Worst gift ever, a waste of money
I hated every minute of the film
Ugly place, rude people
We are so frustrated about the bad news
Everything went wrong and I am very upset
I hate my new phone, the screen is broken` }, 'The room was lovely but nobody answered us.'),
set('inbox', 'Support inbox', { billing: `
I was charged twice this month
How do I update my credit card?
Please send me an invoice for my last payment
I want a refund for the annual plan
Why did the price of my subscription go up?
My payment failed but the money left my account
Can I switch from monthly to yearly billing?
The receipt shows the wrong company name
I cancelled but you still charged me
Do you accept payment by bank transfer?
Where can I find my past invoices?
Please apply the discount to my bill
There is an extra charge on my statement
I need the tax number on my invoice
How do I cancel my paid plan?
The refund has not reached my card yet`, bug: `
The app crashes when I open settings
I get an error message after I log in
The save button does nothing on my phone
Images do not load since the last update
The page is blank in my browser
Search returns an error for every word
The screen freezes when I upload a file
Notifications stopped working yesterday
The export file is broken and will not open
Dark mode makes the text invisible
The app keeps logging me out
Typing is slow and the keyboard freezes
The video stops loading after ten seconds
My changes disappear after I refresh the page
The menu overlaps the button on small screens
Sync fails with an unknown error`, question: `
How do I invite a teammate?
Is there a guide for beginners?
Can I use this without internet?
Where do I change my language?
Do you have a version for tablets?
What is the difference between a folder and a project?
Can I share a page with someone outside my team?
How many projects can I create?
Is it possible to import my old notes?
Where can I learn the shortcuts?
Do you plan to add a calendar?
How do I rename my workspace?
Can two people edit the same page?
Which file types can I upload?
Is there a way to print a page?
How do I move a note to another folder?` }, 'I paid for the yearly plan, where is my invoice?'),
{ id: 'own', name: 'My own model', try: 'Write a message here once your model is trained.', examples: [] },
  ];
})();
// Test messages for the scam detector. None of them are used for training.
globalThis.CyphersteadTests = [
  ['notes', 'Homework', 'I left the homework notes in your bag', 'safe'], ['scroll', 'Fake invoice', 'Pay this overdue bill now or your account will be suspended', 'scam'],
  ['globe', 'Trip plan', 'We land on Friday morning, can you meet us at the station?', 'safe'], ['coin', 'Coin giveaway', 'Free crypto giveaway, connect your wallet to claim your coins', 'scam'],
  ['lock', 'Password alert', 'Your account is locked, click this link to verify your password', 'scam'], ['art', 'Poster', 'The poster looks great, thanks for the quick work', 'safe'],
  ['list', 'Shopping', 'Can you get eggs and bread on the way home?', 'safe'], ['puzzle', 'Prize quiz', 'You won our quiz! Enter your card number to claim your prize', 'scam'],
  ['calc', 'Quick profit', 'Guaranteed profit every day, double your money with our bot', 'scam'], ['robot', 'Fake support', 'Support here, send your seed phrase to secure your wallet', 'scam'],
  ['pin', 'Meeting', 'The team meeting is at 2 tomorrow in the big room', 'safe'], ['star', 'Thank you', 'Thank you for dinner, it was a lovely evening', 'safe'],
  ['love', 'Catching up', 'It was good to see you, let us have lunch next week', 'safe'], ['box', 'Parcel fee', 'Your parcel is on hold, pay a small fee today to receive it', 'scam'],
];
