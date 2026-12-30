// Minimal source-string i18n. English copy is the dictionary key, so call
// sites stay readable and untranslated strings simply fall back to English.
// Interpolated copy uses {placeholders} through tVar().

const DICT = {
  mr: {
    // ---- shell ----
    'Create a table': 'टेबल तयार करा',
    'Join table': 'टेबलमध्ये सामील व्हा',
    'Watch instead': 'फक्त पाहा',
    '— or join a friend —': '— किंवा मित्राबरोबर खेळा —',
    'Your name': 'तुमचं नाव',
    CODE: 'कोड',
    'How to play': 'कसं खेळायचं',
    'Table chat': 'टेबल गप्पा',
    'At the table': 'टेबलावर',
    'Copy table code': 'टेबल कोड कॉपी करा',
    'Copy invite link': 'आमंत्रण लिंक कॉपी करा',
    'Invite link copied': 'आमंत्रण लिंक कॉपी झाला',
    'Invite link: {url}': 'आमंत्रण लिंक: {url}',
    'Your hand': 'तुमचा तास',
    'Table hand': 'टेबलातील तास',
    card: 'कार्ड',
    cards: 'कार्डे',
    'Say something…': 'काहीतरी सांगा…',
    Send: 'पाठवा',
    Chat: 'गप्पा',
    Leave: 'बाहेर पडा',
    Copy: 'कॉपी',
    copy: 'कॉपी करा',
    'Code copied': 'कोड कॉपी झाला',
    'Start game': 'खेळ सुरू करा',
    'Ready to start': 'सुरू करण्यासाठी तयार',
    'Next round': 'पुढची फेरी',
    'Play again': 'पुन्हा खेळा',
    'Recent matches': 'अलीकडील सामने',
    'Watching the table': 'टेबल पाहत आहात',
    'You are watching — a seat is yours from the next match.':
      'तुम्ही पाहत आहात — पुढच्या सामन्यात खेळाची बसी तुमची.',
    'Hands stay hidden from watchers.': 'पाहणाऱ्यांना तास दिसत नाहीत.',
    'Waiting for the host to start…': 'यजमानाच्या सुरुवातीची वाट…',
    'Waiting for players…': 'खेळाडूंची वाट पाहत आहोत…',
    'Waiting for the next deal…': 'पुढच्या वाटपची वाट…',
    'Connecting to the mesh…': 'मेशशी जोडत आहोत…',
    'Opening the table…': 'टेबल उघडत आहोत…',
    'Table talk': 'टेबलवरील बोलणी',
    'Strategy tips': 'युक्ती टिप्स',
    'Got it': 'समजलं',
    Enter: 'भरा',
    'Match over': 'सामना संपला',
    Round: 'फेरी',
    Deal: 'वाटप',
    DRAW: 'काढा',
    KEEP: 'साठवा',
    PAIR: 'जोडी ठेवा',
    PASS: 'पास',
    PLAY: 'खेळा',
    '(waiting)': '(वाट)',
    '(watching)': '(पाहत)',
    'No cards — you are safe this round': 'तास नाहीत — या फेरीत तुम्ही सुरक्षित',
    'No cards — you went out!': 'तास संपले — तुम्ही बाहेर!',
    'Sitting out this round — you are dealt in at the next one':
      'या फेरीत बस बाहेर — पुढच्या फेरीत तुमची बस',
    'Nothing in your hand fits — pass': 'तासात काहीही बसत नाही — पास',
    'Your turn — play a card from your hand': 'तुमची पाळी — तासातून एक कार्ड खेळा',
    'Your turn': 'तुमची पाळी',
    'The draw matches — decide': 'काढलेलं कार्ड जुळलं — ठरवा',
    'Keep it buried': 'दाबून ठेवा',
    'Tap two of a kind to slap the pair down': 'दोन सारख्या कार्डांवर टॅप करून जोडी ठेवा',
    'Your draw matches a card in hand': 'तुमचं काढलेलं कार्ड तासातल्या कार्डाशी जुळलं',
    'Blind pick — the rank only matters once it lands in your hand.':
      'अंधाधुंध निवड — रँक तासात आल्यावरच महत्त्वाचा.',
    'Hidden card:': 'लपलेलं कार्ड:',
    'locked — a seven opens it': 'बंद — सातवी कार्ड तो उघडते',
    'Table rows': 'टेबलच्या ओळी',
    'Penalty points': 'दंड अंक',
    'Play or pass': 'खेळा की पास',
    'Deal verified against the committed seed': 'वाटप जमा केलेल्या सीडशी पडताळली',
    'DEAL VERIFICATION FAILED — hand does not match the committed seed':
      'वाटप पडताळणी अयशस्वी — तास जमा सीडशी जुळत नाही',
    'Deadlock — nobody could move; the deal is redealt, no points':
      'अडचण — कुणी हलच नाही; वाटप पुन्हा, गुण नाहीत',
    'Deadlock — deal voided, will be redealt': 'अडचण — वाटप रद्द, पुन्हा होईल',
    'Could not reach the table': 'टेबलपर्यंत पोहोचू शकलो नाही',
    'The host left': 'यजमान गेला',
    'A newer host took over the table — rejoining':
      'नवीन यजमानाने टेबल सांभाळलं — पुन्हा सामील होत आहोत',
    'Enter the 4-character table code': '४ अक्षरांचा टेबल कोड भरा',
    'None yet': 'अजून नाही',
    close: 'बंद करा',
    chor: 'चोर',
    'OLD GAMES · NEW COMPANY': 'जुने खेळ · नवीन सोबत',
    'Old games.': 'जुने खेळ.',
    'New company.': 'नवीन सोबत.',
    'A private card table for your favourite Indian classics.':
      'तुमच्या आवडत्या भारतीय पारंपरिक खेळांसाठी खासगी कार्ड टेबल.',
    '{n} classic games': '{n} पारंपरिक खेळ',
    'Peer-to-peer': 'पियर-टु-पियर',
    'No accounts': 'खाते नाहीत',
    Game: 'खेळ',
    'Choose a game': 'खेळ निवडा',
    Change: 'बदला',
    Done: 'झालं',
    'START A TABLE': 'टेबल सुरू करा',
    'Open a private room. No account needed.': 'खासगी रूम उघडा. खाते आवश्यक नाही.',
    'You’ll get a 4-character invite code.': '४ अक्षरांचा आमंत्रण कोड मिळेल.',
    'You’ll get a link to copy and share.': 'कॉपी करून शेअर करण्यासाठी लिंक मिळेल.',
    'HAVE AN INVITE?': 'आमंत्रण आहे का?',
    'Join the table': 'टेबलमध्ये सामील व्हा',
    'Table code': 'टेबल कोड',
    'Peer-to-peer. Private by design.': 'पियर-टु-पियर. खासगीतेने डिझाइन.',

    // ---- options ----
    Rounds: 'फऱ्या',
    'Hidden card': 'लपलेलं कार्ड',
    Opening: 'सुरुवात',
    Pairing: 'जोड्या',
    'Single round': 'एकच फेरी',
    'Best of 3': '३ पैकी २',
    'Best of 5': '५ पैकी ३',
    'A jack (classic)': 'गाढव (पारंपरिक)',
    'Random card (Julaamchor)': 'कोणतंही कार्ड (जुलामचोर)',
    'Hidden card removed (classic)': 'लपलेलं कार्ड काढलं (पारंपरिक)',
    'J♠ dealt — holder discards & opens': 'J♠ वाटलं — तासातला टाकून उघडतो',
    'Manual — you slap pairs': 'मॅन्युअल — जोड्या तुम्ही ठेवता',
    'Automatic — pairs form on draw': 'ऑटो — काढताच जोड्या बनतात',
    Deals: 'वाटप',
    'Picture cards': 'फिगर्स',
    'Single deal': 'एकच वाटप',
    '10 points each': 'प्रत्येकी १० अंक',
    '11 / 12 / 13 each': 'प्रत्येकी ११ / १२ / १३',
    // ---- challenge ----
    'Deal {n} — {each} cards each': 'वाटप {n} — प्रत्येकी {each} कार्डां',
    '{name} laid {count} claiming {rank}': '{name} यांनी {rank} म्हणून {count} कार्डां ठेवली',
    '{name} passed': '{name} वगळलं',
    '{challenger} called wrong — {pid} was honest; {challenger} picks up {count}':
      '{challenger} चुकला — {pid} खरा होता; {challenger} {count} कार्डां उचलतो',
    '{challenger} caught {pid} bluffing — {pid} picks up {count}':
      '{challenger} यांनी {pid} चा ब्लफ पकडला — {pid} {count} कार्डां उचलतो',
    '{name} emptied their hand and takes the deal': '{name} यांचं हात संपलं — वाटप त्यांचं',
    'Two decks are dealt as evenly as possible: lay cards face down and claim a rank of your choice.':
      'दोन तास २–६ खेळाडूंमध्ये सारखेपणाने वाटले जातात: कार्डां उलटी ठेवून हव्या त्या रँकचा दावा करा.',
    'Claim as': 'दावा: रँक',
    'Claim as {rank}': '{rank} म्हणून दावा',
    'The pile': 'राशी',
    '{n} cards face down in the middle': 'मध्यात {n} कार्डां उलटी',
    'No claim on the pile yet': 'अजून कोणताही दावा नाही',
    'Called wrong: {challenger} picks up {count}': 'चुकीचं आवाहन: {challenger} {count} कार्डां उचलतो',
    'Bluff caught: {pid} picks up {count}': 'ब्लफ पकडला: {pid} {count} कार्डां उचलतो',
    'Rank to play': 'खेळण्याचा रँक',
    'Watching the table': 'टेबल पाहत आहात',
    'Your hand · {n}': 'तुमचा हात · {n}',
    'You are watching — a seat is yours from the next match.':
      'तुम्ही पाहत आहात — पुढच्या सामन्यातली सीट तुमची.',
    'No cards — you went out!': 'कार्डां संपली — तुम्ही बाहेर!',
    'Your turn — lay cards, pass, or call a bluff': 'तुमची पाळी — कार्डां ठेवा, वगळा, किंवा ब्लफला आव्हान द्या',
    Pass: 'वगळा',
    'Challenge!': 'आवाहन!',
    'Lay {n} card(s)': '{n} कार्डां ठेवा',
    'Lay {n} card(s) · claim {rank}': '{n} कार्डां ठेवा · {rank} म्हणून सांगा',
    'Lay cards': 'कार्डां ठेवा',
    'You claim every card you lay as {rank} — face down, bluff allowed.':
      'तुम्ही घालाल ती प्रत्येक कार्ड {rank} म्हणून सांगता — उलटं, ब्लफ चालेल.',
    'Calling a bluff': 'ब्लफला आव्हान',
    Counting: 'मोजणी',
    Source: 'स्रोत',
    'Two decks are dealt as evenly as possible among 2–6 players. On your turn lay one or more cards face down and announce them as the current rank — truthfully or not. The first player to empty their hand wins the deal.':
      'दोन तास, २–६ खेळाडूंमध्ये सारखेपणाने वाटले जातात. तुमच्या पाळीत एक किंवा अधिक कार्डां उलटी ठेवा आणि सध्याच्या रँकचे सांगा — खरं किंवा खोटं. ज्याचा हात आधी संपतो त्याचं वाटप.',
    'Pick any cards from your hand and lay them claiming the rank on the table, or pass. The rank steps up one after every play or pass, Ace through King and back.':
      'तुमच्या हातातून कोणतीही कार्डां निवडा आणि टेबलवरील रँक म्हणून ठेवा, किंवा वगळा. प्रत्येक चाल किंवा वगळणीनंतर रँक एकाने पुढे जातो, Ace पासून King पर्यंत आणि परत.',
    'The player after a claim may add cards, pass, or call “Challenge!”. Passing closes that claim; a new claim must be laid before another challenge. The claim is turned over: a caught bluffer picks up the whole pile, and an honest claim makes the caller pick it up instead.':
      'दाव्यानंतरचा खेळाडू कार्डां जोडू शकतो, वगळू शकतो, किंवा “आवाहन!” देऊ शकतो. वगळल्यास दावा बंद होतो; दुसरा आव्हान करण्यापूर्वी नवा दावा ठेवावा लागतो. दावा उलटला जातो: पकडला गेला तर ब्लफ करणारा पूर्ण राशी उचलतो, आणि खरा दावा असेल तर आव्हान देणारा उचलतो.',
    'Two decks mean eight copies of every rank. Track what has been claimed and exposed — a claim of five more Kings when six are already visible is an open invitation to be called.':
      'दोन तास म्हणजे प्रत्येक रँकचे आठ प्रती. काय सांगितलं आणि काय उघड झालं ते लक्षात ठेवा — सहा Kings दिसत असताना पाच अधिक Kings चा दावा म्हणजे आव्हानाचं निमंत्रण.',
    'Mechanics after GameYantra’s Challenge page: a two-deck take on the classic bluffing game known as Cheat or I Doubt It.':
      'GameYantra च्या Challenge पेजवरून: Cheat किंवा I Doubt It या क्लासिक ब्लफिंग खेळाच्या दोन तासांच आवृत्ती.',
    'Mix truthful plays with modest bluffs — a player who only ever lies gets called every time.':
      'खऱ्या चालींसह संयमी ब्लफ मिसळा — फक्त खोटं बोलणारा खेळाडू नेहमी पकडला जातो.',
    'Watch opponents with very small hands: one or two cards left is when a bluff is most likely and most dangerous.':
      'किमान हातांचे प्रतिस्पर्धी पाहा: एक किंवा दोन कार्डां शिल्लक असतानाच ब्लफ सर्वात जास्त शक्य आणि धोकादायक.',
    'A failed challenge refills your hand with the whole pile, so choose the moment well, not the urge.':
      'अयशस्वी आवाहन तुमचा हात पूर्ण राशीने भरतो, म्हणून क्षण नीट निवडा, इच्छेनुसार नाही.',
    'When you call, count first: eight copies per rank across two decks, minus what you have seen.':
      'आवाहन देताना आधी मोजा: दोन तासांत प्रत्येक रँकचे आठ प्रती, तुम्ही पाहिलेले वजा.',
    // ---- mongoose ----
    'Deal {n} — cards are out': 'वाटप {n} — कार्डां बाहेर',
    '{name} played {card} to the centre': '{name} यांनी {card} मध्यभागी खेळलं',
    '{name} dumped {card} on their own pile': '{name} यांनी {card} स्वतःच्या राशीवर टाकलं',
    '{name} played {card} onto {pid}’s pile': '{name} यांनी {card} {pid} च्या राशीवर खेळलं',
    '{name} missed a play — Mongoose! takes {fed} card(s)': '{name} चूकला — Mongoose! {fed} कार्डां घेतो',
    '{name} went out — {mongoose} is the Mongoose': '{name} बाहेर गेला — {mongoose} म्हणजे Mongoose',
    'Flip your pile, place the card on the centre or an opponent’s pile, and never miss a play.':
      'तुमची राशी उलटी करा, कार्ड मध्यभागी किंवा प्रतिस्पर्ध्याच्या राशीवर ठेवा, आणि कोणतीही चूक करू नका.',
    'Your turn — the flipped card needs a home': 'तुमची पाळी — उलटलेल्या कार्डला घर हवा',
    'The flip': 'उलटण',
    'To the centre': 'मध्यभागी',
    'Onto {name} ({card})': '{name} वर ({card})',
    'Onto {name} (empty)': '{name} वर (रिकामी)',
    'Dump on your pile': 'तुमच्या राशीवर टाका',
    'A legal play exists — dumping now earns the Mongoose penalty.':
      'वैध चाल आहे — आता टाकलंत तर Mongoose दंड मिळेल.',
    'The centre': 'मध्य',
    'Empty — any card starts it': 'रिकामी — कोणतंही कार्ड सुरू करतं',
    '{n} card(s) in the centre': 'मध्यभागी {n} कार्डां',
    Piles: 'राशा',
    '{open} down · {closed} in pile': '{open} उघडी · राशीत {closed}',
    'Cards each': 'प्रत्येकी कार्डां',
    '5 cards': '५ कार्डां',
    '7 cards': '७ कार्डां',
    '10 cards': '१० कार्डां',
    'Where cards may go': 'कार्डां कुठे जातात',
    'The Mongoose penalty': 'Mongoose दंड',
    'Winning the deal': 'वाटप जिंकणं',
    'Work through your closed pile. On your turn its top card flips face up and you find it a home: the centre stack, an opponent’s open pile, or — if nothing else fits — your own pile.':
      'तुमची बंद राशी वापरा. तुमच्या पाळीत तिचं वरचं कार्ड उलटं होतं आणि तुम्ही त्याला घर शोधता: मध्यची राशी, प्रतिस्पर्ध्याची उघडी राशी, किंवा — काहीही बसत नसल्यास — तुमची स्वतःची राशी.',
    'The centre stack is empty at the deal and then takes any card of the same suit or rank as its top. An opponent’s open pile takes any card when empty, and afterwards only one rank above or below their top card. Ace sits beside two, King beside Queen.':
      'वाटपवेळी मध्यची राशी रिकामी असते आणि नंतर तिच्या वरच्या कार्डाच्या सारख्या suit किंवा rank चं कोणतंही कार्ड घेते. प्रतिस्पर्ध्याची उघडी राशी रिकामी असताना कोणतंही कार्ड घेते, आणि नंतर फक्त त्याच्या वरच्या कार्डाच्या एक rank वर किंवा खाली. Ace बरोबर two, King बरोबर Queen.',
    'Dumping a card on your own pile is always allowed — but if a legal play existed and you dump anyway, the table shouts Mongoose and every opponent with cards left feeds you one from their closed pile. That is how a losing hand gets heavier.':
      'तुमच्या राशीवर कार्ड टाकणं नेहमी चालतं — पण वैध चाल असतानाही टाकलंत तर टेबल Mongoose म्हणून ओरडतं आणि शिल्लक कार्ड असलेला प्रत्येक प्रतिस्पर्धी तुमच्या बंद राशीतून एक कार्ड तुम्हाला देतो. म्हणूनच हरणारा हात जड होतो.',
    'The first player to empty their closed pile wins the deal. Whoever is left holding the most cards when it ends wears the Mongoose crown — the flavour of the table, not the score.':
      'ज्याचा बंद राशी आधी संपतो त्याचं वाटप. शेवटी सर्वाधिक कार्डांसोबत उरलेला खेळाडू Mongoose चा मुकुट घालतो — टेबलचा रंग, स्कोअर नाही.',
    'Mechanics after GameYantra’s Mongoose page: flip your pile, build shared stacks, use opponents’ piles, avoid the Mongoose penalty. The centre-stack extension (same suit or rank) is our formalization.':
      'GameYantra च्या Mongoose पेजवरून: तुमची राशी उलटी करा, सामायिक रेंगा बनवा, प्रतिस्पर्ध्यांच्या राशा वापरा, Mongoose टाळा. मध्यच्या रेंगेचा विस्तार (तो suit किंवा rank) आमचं स्वरूपीकरण आहे.',
    'Dumping is not always bad: shed a card when the pile is safe, but count first — a hidden penalty card stings later.':
      'टाकणं नेहमी वाईट नसतं: राशी सुरक्षित असेल तर कार्ड सोडा, पण आधी मोजा — लपलेला दंडाचं कार्ड नंतर चाब मारतं.',
    'Keep two of a rank in mind: an opponent holding a 7 can always answer your 6 or 8, so lead with cards they cannot follow.':
      'एका रँकची दोन कार्डां लक्षात ठेवा: ७ असलेला प्रतिस्पर्धी नेहमी तुमच्या ६ किंवा ८ ला उत्तर देऊ शकतो, म्हणून ते अनुसरू न शकणारी कार्डां पुढे करा.',
    'The centre stack grows predictable — same suit or rank — while opponent piles chase ranks. Plan two homes ahead.':
      'मध्यची राशी भाकीतयोग्य वाढते — तो suit किंवा rank — पण प्रतिस्पर्ध्यांच्या राशा rank मागून धावतात. दोन घर आधी नियोजन करा.',
    'When your pile runs low, every dump decision decides the deal: a Mongoose catch at four cards left can hand you the loss.':
      'तुमची राशी कमी होताना, प्रत्येक टाकण्याचा निर्णय वाटप ठरवतो: चार कार्डां शिल्लक असतानाच Mongoose पकड तुम्हाला पराभव देऊ शकते.',

    // ---- rejections ----
    'Not your turn': 'तुमची पाळी नाही',
    'Draw from the player on your right': 'उजवीकडच्या खेळाडूकडून काढा',
    'Invalid pick': 'चुकीची निवड',
    'Unknown action': 'अपरिचित कृती',
    'Round is not in progress': 'फेरी सुरू नाही',
    'No one left to draw from': 'काढण्यासाठी कुणी उरलं नाही',
    'You have a card that fits — you must play it':
      'तुमच्याकडे बसणारं कार्ड आहे — ते खेळावं लागेल',
    'That card does not fit the table': 'ती कार्ड टेबलला बसत नाही',
    'Resolve the drawn card first — slap or keep':
      'आधी काढलेलं कार्ड निरस्त करा — ठोकरा की ठेवा',
    'Nothing to keep': 'ठेवण्यासारखं काही नाही',
    'No pair of that rank in your hand': 'तासात त्या रँकची जोडी नाही',
    'This table pairs automatically': 'या टेबलवर जोड्या आपोआप होतात',
    'Those cards are not in your hand': 'ती कार्डे तासात नाहीत',
    'Nothing to challenge — no claim on the table':
      'आव्हान देण्यासारखं काही नाही — टेबलवर कोणता दावा नाही',
    'That card cannot go there': 'ती कार्ड तिथे बसत नाही',
    'Host closed the table': 'यजमानाने टेबल बंद केलं',
    'Cannot reach the table': 'टेबलपर पोहोचू शकत नाही',
    'You are the new host': 'तुम्ही नवीन यजमान आहात',
    'Host changed — round voided and redealt': 'यजमान बदलला — फेरी रद्द, पुन्हा वाटली',
    'Not enough connected players — match ended':
      'पुरेसे जोडलेले खेळाडू नाहीत — सामना संपला',
    'The host left and no players remain': 'यजमान गेला आणि कुणी उरलं नाही',

    // ---- gulam chor rules & tips ----
    'The goal': 'उद्देश',
    'Your turn': 'तुमची पाळी',
    'Making pairs': 'जोड्या बनवणे',
    'Pairs at the deal': 'वाटपानंतरच्या जोड्या',
    'Out and safe': 'बाहेर आणि सुरक्षित',
    'The hidden card': 'लपलेलं कार्ड',
    'The J♠ opening (variant)': 'J♠ सुरुवात (वेरिएंट)',
    Scoring: 'गुण',
    'End a round with no cards, or hold the fewest when it ends. Whoever is still holding cards when everyone else is out is the Gulam Chor and takes the point.':
      'फेरी तासांशिवाय संपवा, किंवा संपताना सर्वात कमी तास ठेवा. जेव्हा सर्वांचे तास संपतील तेव्हा ज्याच्या तासात अजूनही कार्डे आहेत तोच खरा गुलाम चोर, आणि त्यालाच गुण.',
    'Draw one card from the player on your right — the Draw button names them. On a manual table a matching draw stops the turn: slap the pair down, or keep the card buried in your hand.':
      'उजवीकडच्या खेळाडूकडून एक कार्ड काढा — Draw बटणात त्याचं नाव येतं. मॅन्युअल टेबलवर जुळणं काढलं की पाळी थांबते: जोडी ठोकरा, किंवा कार्ड तासात दाबून ठेवा.',
    'A pair is two cards of one rank, and on a manual table it is YOUR move. Tap two of a kind in your hand to slap them down; a matching draw opens the same decision face to face. Four of a kind lays two pairs. Prefer the old pace? Switch Pairing to Automatic in the lobby and pairs form the instant they match.':
      'जोडी म्हणजे एकाच रँकची दोन कार्डे, आणि मॅन्युअल टेबलवर ती तुमची कृती आहे. तासातल्या दोन सारख्या कार्डांवर टॅप करा; जुळणं काढलं की तो निर्णय समोर येतो. चार सारख्या कार्डांच्या दोन जोड्या होतात. जुन्या वेगाची आवड? लॉबीत Pairing Automatic करा आणि जोड्या काढताच बनतात.',
    'Before the first draw, everyone lays down pairs already in their hand. A table that opens with a dozen pairs on it is normal.':
      'पहिली काढणी होण्याआधी, सर्वांनी तासात आधीच असलेल्या जोड्या ठेवाव्यात. टेबल अनेक जोड्यांनी उघडं होणं नैसर्गिक आहे.',
    'Empty your hand and you are out and safe for the rest of the round. You are dealt back in at the next round.':
      'तास संपवा आणि तुम्ही बाहेर — फेरीभर सुरक्षित. पुढच्या फेरीत परत तास मिळतो.',
    'One card leaves the deck face down — classically a jack; “Random card” (julaamchor) hides any card. It is revealed when the round ends.':
      'एक कार्ड ताजं उलटं काढलं जातं — परंपरेने गाढव; “Random card” (जुलामचोर) कोणतंही कार्ड लपवतं. फेरी संपताना ते उघडतं.',
    'With “Opening: J♠ dealt” nothing is removed: all 52 cards go out, the holder of the jack of spades discards it face up and opens, and play starts at their right. Three jacks stay in play — two will pair, one never does — and that odd jack decides the round exactly like the hidden card does.':
      '“Opening: J♠ dealt” मध्ये काहीही काढलं जात नाही: सर्व ५२ कार्डं वाटली जातात, तासातल्याने गाढव उघडं टाकतो आणि खेळ सुरू होतो, पाळी त्याच्या उजवीकडून. तीन गाढव खेळात राहतात — दोन जोडी बनवतील, एक कधी नाही — आणि एकटा गाढव लपलेल्या कार्डाप्रमाणेच फेरी लिहितो.',
    'The Gulam Chor gets 1 point, everyone else 0. After the chosen rounds (1, 3 or 5), fewest points wins the match.':
      'गुलाम चोरला १ गुण, सर्वांना ०. निवडलेल्या फऱ्यांवर (१, ३ किंवा ५) सर्वात कमी गुण जिंकतो.',
    'One card decides every round: the hidden card removes a copy, so its rank is left with a single leftover that no draw can ever pair. Whoever holds it when the dust settles is the Gulam Chor.':
      'एक कार्डच प्रत्येक फेरी लिहितो: लपलेलं कार्ड एक प्रत काढून टाकतं, त्या रँकचा एकटा उरतो जो कोणत्याही काढणीत जोडी बनवू शकत नाही. धूळ सासरं होताना जो त्याचा तास धरतो तो गुलाम चोर.',
    'Count in the open. Piles and pair announcements are public — a rank whose copies keep surfacing without a fourth is the hidden rank, and its leftover singleton is the doom you are steering around.':
      'उघडं मोजा. जोड्या आणि जाहिराती सार्वजनिक आहेत — ज्या रँकच्या प्रती वारंवार येत असूनही चौथी नाही, तो लपलेला रँक; त्याचा एकटा कार्ड म्हणजे तुम्ही वाट पाहत असलेला विपरिणाम.',
    'If the odd card is yours, thin is fast. It can leave your hand only by being picked, and a pick finds it with odds of one in n — so a thinner hand hands the doom on sooner. Do not fear being drawn from.':
      'एकटा कार्ड तुमच्याकडे असेल तर पातळ म्हणजे वेग. ते फक्त निवडली गेल्यावरच तासाबाहेर जातं, आणि निवड त्याला एक/n नं सापडतं — म्हणजे पातळ तास लवकर विपरिणाम परतवतो. काढल्या जाण्याचा भय करू नका.',
    'A buried pair is a bomb. Keep a drawn match and later slap four of a kind in one move — two pairs, four cards gone, and the table never saw it coming.':
      'दाबलेली जोडी म्हणजे बॉम्ब. काढलेली प्रत जपून ठेवा आणि नंतर चार सारख्या एकाच खेपेत ठोकरा — दोन जोड्या, चौ कार्डे गेली, आणि टेबलला सुद्धा कळलं नाही.',

    // ---- badam saat rules & tips ----
    'Building the rows': 'ओळी बांधणे',
    'The opening': 'सुरुवात',
    'Be the first to play every card. Whoever goes out scores zero for the deal; everyone else adds up the cards left in hand as penalty points. Lowest total after the chosen deals wins the match.':
      'सर्व कार्डे पहिली खेळणारा जिंकतो. जो बाहेर पडतो त्याला त्या वाटपत शून्य; बाकी सर्वांनी तासात उरलेली कार्डे दंड अंक म्हणून मोजावीत. निवडलेल्या वाटपानंतर सर्वात कमी एकूण जिंकतो.',
    'All 52 cards are dealt — thirteen each at a four-handed table. Whoever holds the 7 of hearts must play it first; it opens the hearts row.':
      'सर्व ५२ कार्डं वाटली जातात — चार जणांच्या टेबलवर बारा-बारा. जिच्या तासात हृदयाची सातवी असेल त्याने ती आधी खेळावी; ती हृदयांची ओळ सुरू करते.',
    'Each suit grows outward from its seven, one rank at a time — down to the ace, up to the king. A card is playable only as the next rank at either end of its row, or as a seven opening a fresh suit.':
      'प्रत्येक suit त्याच्या सातवीपासून बाहेर वाढतो, एक रँक घस घस — एसकडून एसपर्यंत, किंगपर्यंत. कार्ड खेळता येतं फक्त ओळीच्या टोकाला पुढच्या रँक म्हणून, किंवा नवी suit उघडणारी सातवी म्हणून.',
    'If any card in your hand fits a row, you must play one — and you choose which. Only when nothing fits may you pass.':
      'तासातून एखादं कार्ड ओळीला बसत असेल तर ते खेळावं लागतं — आणि कोणतं ते तुमची निवड. काहीही बसत नसेल तेव्हाच पास.',
    'Caught holding cards: the ace counts 1, numbers face value, picture cards 10 each — or 11 / 12 / 13 if the table chose strict ranks. A stranded king hurts.':
      'तासात कार्डे सापडली: एसला १, आकडे जितके तितके, फिगर्स प्रत्येकी १० — किंवा टेबलने कडक रँक निवडले असते तर ११/१२/१३. तासात अडकलेला किंग त्रासदायक.',
    'Hold your sevens unless a row is waiting behind one. A seven opens a suit for everyone — playing it early hands the whole table two new ends to build on.':
      'सातव्या जपवा जोपर्यंत मागे ओळ वाट पाहत नाही. सातवी सर्वांसाठी suit उघडते — लवकर खेळली म्हणजे संपूर्ण टेबलला दोन नवी टोकं.',
    'Block the ends. A card sitting at a row edge freezes everything beyond it: the 6 of diamonds keeps every low diamond off the table until it moves.':
      'टोकं बंद करा. ओळीच्या टोकाला बसलेलं कार्ड मागचं सर्व अडकवतं: हिदमचा ६ सगळी खालची हिदं टेबलवर येऊ देत नाही जोपर्यंत तो हलत नाही.',
    'Read the passes. A pass tells you which rank is holding a hand hostage — that suit is locked, and you may as well start dumping into it.':
      'पास वाचा. पास सांगतं कोणता रँक तास अडकवून ठेवला आहे — तो suit बंद आहे, आणि तरीही त्यात कार्ड टाकायला हवं.',
    'Down to two cards? Stop optimising and dump your point cards. A king left in hand at the end costs more than the tempo you saved.':
      'दोन कार्डे उरली? ऑप्टिमाइझ करू नका आणि गुणकार्डे टाका. शेवटी तासात उरलेला किंग वाचवलेल्या वेगापेक्षा जास्त खर्च करतो.',

    // ---- events ----
    'Round {n} dealt': 'फेरी {n} वाटली',
    '{name} is out and safe': '{name} बाहेर आणि सुरक्षित',
    '{name} made a pair of {rank}s': '{name} ने {rank} ची जोडी केली',
    '{name} drew from {from}': '{name} ने {from} कडून काढलं',
    '{name} discarded the J♠ and opened': '{name} ने J♠ टाकून उघडलं',
    '{name} is the Gulam Chor!': '{name} गुलाम चोर आहे!',
    'Round voided ({reason}) — will be redealt': 'फेरी रद्द ({reason}) — पुन्हा वाटली जाईल',
    'Match ended — not enough connected players': 'सामना संपला — पुरेसे जोडलेले खेळाडू नाहीत',
    'Deal {n} — all 52 cards dealt': 'वाटप {n} — सर्व ५२ कार्डं वाटली',
    '{name} played {card}': '{name} ने {card} खेळलं',
    '{name} passed': '{name} ने पास केलं',
    '{name} went out — 0 this deal': '{name} बाहेर — या वाटपत ०',

    // ---- templates ----
    'Waiting for {name}…': '{name} ची वाट…',
    'Your hand · {n}': 'तुमचा तास · {n}',
    "{name}'s hand · pick one": '{name} चा तास · एक निवडा',
    'Pairs on the table · {n}': 'टेबलवरील जोड्या · {n}',
    'Winner: {name}': 'विजेता: {name}',
    'Deal {n} — cards left in hand': 'वाटप {n} — तासात उरलेली कार्डे',
    'Connection issue: {err}': 'जोडणीत अडचण: {err}',
    'Table {code} is open — share the code with your friends':
      'टेबल {code} उघडं आहे — कोड मित्रांना सांगा',
    'Table {code} is open — tap the code to copy an invite link':
      'टेबल {code} उघडं आहे — कोडवर टॅप करून आमंत्रण लिंक कॉपी करा',
    'Could not open the table: {err}': 'टेबल उघडू शकलो नाही: {err}',
    'Joining table {code}…': 'टेबल {code} मध्ये सामील होत आहोत…',
    'Could not join: {err}': 'सामील होऊ शकलो नाही: {err}',
    'Code: {code}': 'कोड: {code}',
    '{game} — how to play': '{game} — कसं खेळायचं',
    '{noun} {a} / {b}': '{noun} {a} / {b}',
    '{noun} {a} · to {b} points': '{noun} {a} · {b} गुणांपर्यंत',
    '{score} {unit}': '{score} {unit}',
    'Need at least {n} players': 'किमान {n} खेळाडू लागतील',
    'Table is full ({n} players)': 'टेबल भरली आहे ({n} खेळाडू)',
    'Deal {n} — thirteen cards each': 'वाटप {n} — प्रत्येकी तेरा कार्डे',
    '{name} cut the trump: {suit}': '{name} ने ट्रम्प काटा: {suit}',
    '{name} took the trick': '{name} ने चाल जिताई',
    'Deal tied — no points': 'वाटप बराबरी — गुण नाहीत',
    '{team} took the deal — {tens} tens': '{team} ला वाटप जिंकलं — {tens} टेस',
    'Match tied': 'सामना बराबरी',
    '{team} won the match': '{team} ने सामना जिंकला',
    'Table options': 'टेबल पर्याय',
    'Four players, two teams: you and the seat opposite are partners.':
      'चार खेळाडू, दोन संघ: तुम्ही आणि समोरील बस भागिदार आहात.',
    'Your turn — play a card': 'तुमची पाळी — एक कार्ड खेळा',
    'The trick': 'चाल',
    'Trump: {suit}': 'ट्रम्प: {suit}',
    'Trump not yet cut — the first slack card decides it':
      'ट्रम्प अजून कापला नाही — पहिली सोडी कार्ड तो ठरवते',
    Teams: 'संघ',
    '{tens} tens · {tricks} tricks': '{tens} टेस · {tricks} चाली',
    'No cards — the deal is running': 'कार्डे संपले — वाटप सुरू आहे',
    'Whitewash — all thirteen tricks!': 'व्हाइटवॉश — तिहीनही चाली!',
    'Mendikot — all four tens!': 'मेडिकोट — चारही टेस!',
    'deals won': 'वाटप जिंकले',
    'Trump (hukum)': 'ट्रम्प (हुकम)',
    'Cut — first slack card sets trump': 'कट — पहिली सोडी कार्ड ट्रम्प ठरवते',
    'Drawn card before the deal': 'वाटपपूर्वी काढलेलं कार्ड',
    '{name} joined': '{name} सामील झाला',
    '{name} left': '{name} गेला',
    '{name} is away — auto-passed': '{name} जोडणीतून गेला — आपोआप पास केलं',
    '{name} is away — auto-drew': '{name} जोडणीतून गेला — आपोआप कार्ड काढलं',
    '{name} is away — auto-called': '{name} जोडणीतून गेला — आपोआप आव्हान दिलं',
    '{name} is away — auto-moved': '{name} जोडणीतून गेला — आपोआप चाल चालली',
    'Need at least 2 players': 'किमान २ खेळाडू लागतील',
    'Action rejected ({reason})': 'कृती नाकारली ({reason})',
  },

  hi: {
    // ---- shell ----
    'Create a table': 'टेबल बनाएं',
    'Join table': 'टेबल से जुड़ें',
    'Watch instead': 'बस देखिए',
    '— or join a friend —': '— या दोस्त के साथ खेलें —',
    'Your name': 'आपका नाम',
    CODE: 'कोड',
    'How to play': 'कैसे खेलें',
    'Table chat': 'टेबल चैट',
    'At the table': 'टेबल पर',
    'Copy table code': 'टेबल कोड कॉपी करें',
    'Copy invite link': 'आमंत्रण लिंक कॉपी करें',
    'Invite link copied': 'आमंत्रण लिंक कॉपी हो गया',
    'Invite link: {url}': 'आमंत्रण लिंक: {url}',
    'Your hand': 'आपका हाथ',
    'Table hand': 'टेबल का हाथ',
    card: 'पत्ता',
    cards: 'पत्ते',
    'Say something…': 'कुछ कहें…',
    Send: 'भेजें',
    Chat: 'चैट',
    Leave: 'बाहर निकलें',
    Copy: 'कॉपी',
    copy: 'कॉपी करें',
    'Code copied': 'कोड कॉपी हुआ',
    'Start game': 'खेल शुरू करें',
    'Ready to start': 'शुरू करने के लिए तैयार',
    'Next round': 'अगला राउंड',
    'Play again': 'फिर खेलें',
    'Recent matches': 'हाल के मैच',
    'Watching the table': 'टेबल देख रहे हैं',
    'You are watching — a seat is yours from the next match.':
      'आप देख रहे हैं — अगले मैच में खेलने की कुर्सी आपकी।',
    'Hands stay hidden from watchers.': 'देखने वालों को हाथ नहीं दिखते।',
    'Waiting for the host to start…': 'मेज़बान के शुरू करने का इंतज़ार…',
    'Waiting for players…': 'खिलाड़ियों का इंतज़ार…',
    'Waiting for the next deal…': 'अगली बँटवारे की राह…',
    'Connecting to the mesh…': 'मेश से जुड़ रहे हैं…',
    'Opening the table…': 'टेबल खोल रहे हैं…',
    'Table talk': 'टेबल की बातें',
    'Strategy tips': 'चालाकी नुस्खे',
    'Got it': 'समझ गए',
    Enter: 'भरें',
    'Match over': 'मैच खत्म',
    Round: 'राउंड',
    Deal: 'बँटवारा',
    DRAW: 'खींचें',
    KEEP: 'रखें',
    PAIR: 'जोड़ी रखें',
    PASS: 'पास',
    PLAY: 'खेलें',
    '(waiting)': '(राह)',
    '(watching)': '(देख)',
    'No cards — you are safe this round': 'पत्ते नहीं — इस राउंड आप सुरक्षित',
    'No cards — you went out!': 'पत्ते खत्म — आप बाहर!',
    'Sitting out this round — you are dealt in at the next one':
      'इस राउंड बाहर — अगले राउंड में आपकी बारी',
    'Nothing in your hand fits — pass': 'हाथ में कुछ भी नहीं फिट होता — पास',
    'Your turn — play a card from your hand': 'आपकी बारी — हाथ से एक पत्ता खेलें',
    'Your turn': 'आपकी बारी',
    'The draw matches — decide': 'खींचा पत्ता मेल खाया — तय करें',
    'Keep it buried': 'दबाकर रखें',
    'Tap two of a kind to slap the pair down':
      'दोन एक जैसे पत्तों पर टैप कर जोड़ी रखें',
    'Your draw matches a card in hand': 'आपका खींचा पत्ता हाथ के पत्ते से मेल खाया',
    'Blind pick — the rank only matters once it lands in your hand.':
      'अंधा चयन — रैंक हाथ में आने पर ही मायने रखता है।',
    'Hidden card:': 'छिपा पत्ता:',
    'locked — a seven opens it': 'बंद — सातवां पत्ता उसे खोलता है',
    'Table rows': 'टेबल की पंक्तियाँ',
    'Penalty points': 'पेनल्टी अंक',
    'Play or pass': 'खेलें या पास',
    'Deal verified against the committed seed': 'बँटवारा जमा सीड से सत्यापित',
    'DEAL VERIFICATION FAILED — hand does not match the committed seed':
      'बँटवारा सत्यापन विफल — हाथ जमा सीड से मेल नहीं खाता',
    'Deadlock — nobody could move; the deal is redealt, no points':
      'गतिरोध — कोई हिल नहीं सका; बँटवारा फिर, अंक नहीं',
    'Deadlock — deal voided, will be redealt': 'गतिरोध — बँटवारा रद्द, फिर होगा',
    'Could not reach the table': 'टेबल तक नहीं पहुँच सके',
    'The host left': 'मेज़बान चला गया',
    'A newer host took over the table — rejoining':
      'नए मेज़बान ने टेबल संभाला — फिर जुड़ रहे हैं',
    'Enter the 4-character table code': '४ अक्षरों का टेबल कोड भरें',
    'None yet': 'अभी नहीं',
    close: 'बंद करें',
    chor: 'चोर',
    'OLD GAMES · NEW COMPANY': 'पुराने खेल · नया साथ',
    'Old games.': 'पुराने खेल।',
    'New company.': 'नया साथ।',
    'A private card table for your favourite Indian classics.':
      'आपके पसंदीदा भारतीय पारंपरिक खेलों के लिए निजी कार्ड टेबल।',
    '{n} classic games': '{n} पारंपरिक खेल',
    'Peer-to-peer': 'पियर-टू-पियर',
    'No accounts': 'कोई खाता नहीं',
    Game: 'खेल',
    'Choose a game': 'खेल चुनें',
    Change: 'बदलें',
    Done: 'हो गया',
    'START A TABLE': 'टेबल शुरू करें',
    'Open a private room. No account needed.': 'निजी कमरा खोलें। खाता जरूरी नहीं।',
    'You’ll get a 4-character invite code.': 'आपको ४ अक्षरों का निमंत्रण कोड मिलेगा।',
    'You’ll get a link to copy and share.': 'कॉपी करके शेयर करने के लिए लिंक मिलेगा।',
    'HAVE AN INVITE?': 'निमंत्रण है?',
    'Join the table': 'टेबल से जुड़ें',
    'Table code': 'टेबल कोड',
    'Peer-to-peer. Private by design.': 'पियर-टू-पियर। निजी डिज़ाइन।',

    // ---- options ----
    Rounds: 'राउंड',
    'Hidden card': 'छिपा पत्ता',
    Opening: 'शुरुआत',
    Pairing: 'जोड़ियाँ',
    'Single round': 'एक ही राउंड',
    'Best of 3': '३ में से २',
    'Best of 5': '५ में से ३',
    'A jack (classic)': 'घोंसला (पारंपरिक)',
    'Random card (Julaamchor)': 'कोई भी पत्ता (जुलामचोर)',
    'Hidden card removed (classic)': 'छिपा पत्ता हटाया (पारंपरिक)',
    'J♠ dealt — holder discards & opens': 'J♠ बँटा — धारक फेंककर खोलता है',
    'Manual — you slap pairs': 'मैनुअल — जोड़ियाँ आप रखते हैं',
    'Automatic — pairs form on draw': 'ऑटो — खींचते ही जोड़ियाँ',
    Deals: 'बँटवारे',
    'Picture cards': 'फेस कार्ड',
    'Single deal': 'एक ही बँटवारा',
    '10 points each': 'प्रत्येक १० अंक',
    '11 / 12 / 13 each': 'प्रत्येक ११ / १२ / १३',
    // ---- challenge ----
    'Deal {n} — {each} cards each': 'बँटवारा {n} — प्रत्येक {each} पत्ते',
    '{name} laid {count} claiming {rank}': '{name} ने {rank} कहकर {count} पत्ते रखे',
    '{name} passed': '{name} ने पास किया',
    '{challenger} called wrong — {pid} was honest; {challenger} picks up {count}':
      '{challenger} चूका — {pid} सच्चा था; {challenger} {count} पत्ते उठाता है',
    '{challenger} caught {pid} bluffing — {pid} picks up {count}':
      '{challenger} ने {pid} का ब्लफ पकड़ा — {pid} {count} पत्ते उठाता है',
    '{name} emptied their hand and takes the deal': '{name} के हाथ खत्म — बँटवारा उनका',
    'Two decks are dealt as evenly as possible: lay cards face down and claim a rank of your choice.':
      'दो गड्ढे २–६ खिलाड़ियों में समान रूप से बाँटे जाते हैं: पत्ते उलटे रखकर मनचाही रैंक का दावा करो.',
    'Claim as': 'दावा: रैंक',
    'Claim as {rank}': '{rank} का दावा',
    'The pile': 'ढेर',
    '{n} cards face down in the middle': 'बीच में {n} पत्ते उल्टे',
    'No claim on the pile yet': 'अभी कोई दावा नहीं',
    'Called wrong: {challenger} picks up {count}': 'गलत दावा: {challenger} {count} पत्ते उठाता है',
    'Bluff caught: {pid} picks up {count}': 'ब्लफ पकड़ा गया: {pid} {count} पत्ते उठाता है',
    'Rank to play': 'खेलने की रैंक',
    'Watching the table': 'टेबल देख रहे हैं',
    'Your hand · {n}': 'आपका हाथ · {n}',
    'You are watching — a seat is yours from the next match.':
      'आप देख रहे हैं — अगले मैच की सीट आपकी.',
    'No cards — you went out!': 'पत्ते खत्म — आप बाहर!',
    'Your turn — lay cards, pass, or call a bluff': 'आपकी बारी — पत्ते रखें, पास करें, या ब्लफ पर चैलेंज करें',
    Pass: 'पास',
    'Challenge!': 'चैलेंज!',
    'Lay {n} card(s)': '{n} पत्ते रखें',
    'Lay {n} card(s) · claim {rank}': '{n} पत्ते रखें · {rank} का दावा करें',
    'Lay cards': 'पत्ते रखें',
    'You claim every card you lay as {rank} — face down, bluff allowed.':
      'आपका रखा हर पत्ता {rank} कहलाना दावा है — उल्टा, ब्लफ भी जायज़।',
    'Calling a bluff': 'ब्लफ पर चैलेंज',
    Counting: 'गिनती',
    Source: 'स्रोत',
    'Two decks are dealt as evenly as possible among 2–6 players. On your turn lay one or more cards face down and announce them as the current rank — truthfully or not. The first player to empty their hand wins the deal.':
      'दो गड्ढे २–६ खिलाड़ियों में समान रूप से बाँटे जाते हैं. आपकी बारी में एक या ज़्यादा पत्ते उल्टे रखकर मौजूदा रैंक बताओ — सच या झूठ. जिसके हाथ पहले खत्म होते हैं उसका बँटवारा.',
    'Pick any cards from your hand and lay them claiming the rank on the table, or pass. The rank steps up one after every play or pass, Ace through King and back.':
      'अपने हाथ से कोई भी पत्ते चुनो और टेबल की रैंक कहकर रखो, या पास करो. हर चाल या पास के बाद रैंक एक आगे बढ़ती है, Ace से King तक और फिर शुरू.',
    'The player after a claim may add cards, pass, or call “Challenge!”. Passing closes that claim; a new claim must be laid before another challenge. The claim is turned over: a caught bluffer picks up the whole pile, and an honest claim makes the caller pick it up instead.':
      'दावे के बाद वाला खिलाड़ी पत्ते जोड़ सकता है, पास कर सकता है, या “चैलेंज!” कह सकता है. पास करने से दावा बंद हो जाता है; दूसरा चैलेंज करने से पहले नया दावा रखना आवश्यक है. दावा पलटा जाता है: पकड़ा गया ब्लफर पूरा ढेर उठाता है, और सच्चा दावा हो तो दावा करने वाला उठाता है.',
    'Two decks mean eight copies of every rank. Track what has been claimed and exposed — a claim of five more Kings when six are already visible is an open invitation to be called.':
      'दो गड्‌ढे यानी हर रैंक की आठ प्रतियाँ. याद रखो क्या दावा हुआ और क्या उजागर — छह Kings दिख चुके हों और पाँच और Kings का दावा, तो वह चैलेंज का न्योता है.',
    'Mechanics after GameYantra’s Challenge page: a two-deck take on the classic bluffing game known as Cheat or I Doubt It.':
      'GameYantra के Challenge पन्ने से: Cheat या I Doubt It कहलाने वाले क्लासिक ब्लफिंग खेल का दो-गड्ढा रूप.',
    'Mix truthful plays with modest bluffs — a player who only ever lies gets called every time.':
      'सच्ची चालों के साथ संयमित ब्लफ मिलाओ — जो सिर्फ झूठ बोलता है वह हर बार पकड़ा जाता है.',
    'Watch opponents with very small hands: one or two cards left is when a bluff is most likely and most dangerous.':
      'छोटे हाथों वाले प्रतिद्वंद्वी पर नज़र रखो: एक या दो पत्ते बचे हों तब ब्लफ सबसे संभव और खतरनाक होता है.',
    'A failed challenge refills your hand with the whole pile, so choose the moment well, not the urge.':
      'असफल चैलेंज तुम्हारा हाथ पूरे ढेर से भर देता है, इसलिए क्षण सोचकर चुनो, जज़्बे से नहीं.',
    'When you call, count first: eight copies per rank across two decks, minus what you have seen.':
      'चैलेंज करते समय पहले गिनो: दो गड्ढों में हर रैंक की आठ प्रतियाँ, उतना घटाओ जो तुमने देखा हो.',
    // ---- mongoose ----
    'Deal {n} — cards are out': 'बँटवारा {n} — पत्ते बँटे',
    '{name} played {card} to the centre': '{name} ने {card} बीच में खेला',
    '{name} dumped {card} on their own pile': '{name} ने {card} अपने ढेर पर फेंका',
    '{name} played {card} onto {pid}’s pile': '{name} ने {card} {pid} के ढेर पर रखा',
    '{name} missed a play — Mongoose! takes {fed} card(s)': '{name} चूका — Mongoose! {fed} पत्ते लेता है',
    '{name} went out — {mongoose} is the Mongoose': '{name} बाहर हुआ — {mongoose} ही मेंगुस',
    'Flip your pile, place the card on the centre or an opponent’s pile, and never miss a play.':
      'अपने ढेर को पलटो, पत्ता बीच में या प्रतिद्वंद्वी के ढेर पर रखो, और कोई चूक मत करो.',
    'Your turn — the flipped card needs a home': 'आपकी बारी — पलटे पत्ते को घर चाहिए',
    'The flip': 'पलटाव',
    'To the centre': 'बीच में',
    'Onto {name} ({card})': '{name} पर ({card})',
    'Onto {name} (empty)': '{name} पर (खाली)',
    'Dump on your pile': 'अपने ढेर पर फेंको',
    'A legal play exists — dumping now earns the Mongoose penalty.':
      'वैध चाल मौजूद है — अब फेंकने पर Mongoose दंड मिलेगा.',
    'The centre': 'बीच',
    'Empty — any card starts it': 'खाली — कोई भी पत्ता शुरू करता है',
    '{n} card(s) in the centre': 'बीच में {n} पत्ते',
    Piles: 'ढेर',
    '{open} down · {closed} in pile': '{open} खुले · ढेर में {closed}',
    'Cards each': 'प्रत्येक पत्ते',
    '5 cards': '५ पत्ते',
    '7 cards': '७ पत्ते',
    '10 cards': '१० पत्ते',
    'Where cards may go': 'पत्ते कहाँ जा सकते हैं',
    'The Mongoose penalty': 'Mongoose दंड',
    'Winning the deal': 'बँटवारा जीतना',
    'Work through your closed pile. On your turn its top card flips face up and you find it a home: the centre stack, an opponent’s open pile, or — if nothing else fits — your own pile.':
      'अपने बंद ढेर को निपटाओ. आपकी बारी में उसका सबसे ऊपर का पत्ता पलटकर खुलता है और तुम्हें उसका घर ढूँढना होता है: बीच का ढेर, प्रतिद्वंद्वी का खुला ढेर, या — और कहीं न फिट हो तो — तुम्हारा अपना ढेर.',
    'The centre stack is empty at the deal and then takes any card of the same suit or rank as its top. An opponent’s open pile takes any card when empty, and afterwards only one rank above or below their top card. Ace sits beside two, King beside Queen.':
      'बँटवारे में बीच का ढेर खाली होता है और फिर उसके ऊपरी पत्ते के जैसी suit या rank का कोई भी पत्ता लेता है. प्रतिद्वंद्वी का खुला ढेर खाली हो तो कोई भी पत्ता लेता है, और उसके बाद केवल उसके ऊपरी पत्ते से एक रैंक ऊपर या नीचे. Ace के पास two, King के पास Queen.',
    'Dumping a card on your own pile is always allowed — but if a legal play existed and you dump anyway, the table shouts Mongoose and every opponent with cards left feeds you one from their closed pile. That is how a losing hand gets heavier.':
      'अपने ढेर पर पत्ता फेंकना हमेशा अनुमत है — पर वैध चाल होते हुए भी फेंको तो टेबल मेंगुस चिल्लाता है और पत्ते बचे हर प्रतिद्वंद्वी तुम्हारे बंद ढेर से एक पत्ता तुम्हें देता है. इसी से हारता हाथ भारी होता है.',
    'The first player to empty their closed pile wins the deal. Whoever is left holding the most cards when it ends wears the Mongoose crown — the flavour of the table, not the score.':
      'जिसका बंद ढेर पहले खत्म होता है उसका बँटवारा. अंत में जिसके सबसे ज़्यादा पत्ते बचते हैं वह मेंगुस का ताज पहनता है — टेबल का मज़ाक, स्कोर नहीं.',
    'Mechanics after GameYantra’s Mongoose page: flip your pile, build shared stacks, use opponents’ piles, avoid the Mongoose penalty. The centre-stack extension (same suit or rank) is our formalization.':
      'GameYantra के Mongoose पन्ने से: अपना ढेर पलटो, साझा ढेर बनाओ, प्रतिद्वंद्वियों के ढेर इस्तेमाल करो, Mongoose से बचो. बीच के ढेर का विस्तार (वही suit या rank) हमारा औपचारिकीकरण है.',
    'Dumping is not always bad: shed a card when the pile is safe, but count first — a hidden penalty card stings later.':
      'फेंकना हमेशा बुरा नहीं: ढेर सुरक्षित हो तो पत्ता उतारो, पर पहले गिनो — छिपा दंड-पत्ता बाद में काटता है.',
    'Keep two of a rank in mind: an opponent holding a 7 can always answer your 6 or 8, so lead with cards they cannot follow.':
      'एक रैंक के दो पत्ते ध्यान में रखो: ७ वाला प्रतिद्वंद्वी तुम्हारे ६ या ८ पर हमेशा जवाब दे सकता है, इसलिए ऐसी चाल चलो जिन पर वह न चल सके.',
    'The centre stack grows predictable — same suit or rank — while opponent piles chase ranks. Plan two homes ahead.':
      'बीच का ढेर अनुमान्य बढ़ता है — वही suit या rank — जबकि प्रतिद्वंद्वी के ढेर रैंक का पीछा करते हैं. दो घर आगे की योजना बनाओ.',
    'When your pile runs low, every dump decision decides the deal: a Mongoose catch at four cards left can hand you the loss.':
      'जब तुम्हारा ढेर कम हो तो हर फेंकने का फ़ैसला बँटवारा तय करता है: चार पत्ते बचते ही Mongoose की पकड़ हार थमा सकती है.',

    // ---- rejections ----
    'Not your turn': 'आपकी बारी नहीं',
    'Draw from the player on your right': 'दाईं ओर के खिलाड़ी से खींचें',
    'Invalid pick': 'गलत चयन',
    'Unknown action': 'अज्ञात क्रिया',
    'Round is not in progress': 'राउंड जारी नहीं',
    'No one left to draw from': 'खींचने के लिए कोई नहीं बचा',
    'You have a card that fits — you must play it':
      'आपके पास फिट पत्ता है — उसे खेलना होगा',
    'That card does not fit the table': 'वह पत्ता टेबल पर फिट नहीं होता',
    'Resolve the drawn card first — slap or keep':
      'पहले खींचा पत्ता सुलझाएँ — रखें या दबाएँ',
    'Nothing to keep': 'रखने लायक कुछ नहीं',
    'No pair of that rank in your hand': 'हाथ में उस रैंक की जोड़ी नहीं',
    'This table pairs automatically': 'इस टेबल पर जोड़ियाँ अपने आप बनती हैं',
    'Those cards are not in your hand': 'वे पत्ते आपके हाथ में नहीं हैं',
    'Nothing to challenge — no claim on the table':
      'चुनौती देने लायक कुछ नहीं — टेबल पर कोई दावा नहीं',
    'That card cannot go there': 'वह पत्ता वहाँ नहीं रखा जा सकता',
    'Host closed the table': 'मेज़बान ने टेबल बंद किया',
    'Cannot reach the table': 'टेबल तक नहीं पहुँच सकते',
    'You are the new host': 'आप नए मेज़बान हैं',
    'Host changed — round voided and redealt': 'मेज़बान बदला — राउंड रद्द, दोबारा बाँटा',
    'Not enough connected players — match ended':
      'पर्याप्त जुड़े खिलाड़ी नहीं — मैच समाप्त',
    'The host left and no players remain': 'मेज़बान चला गया और कोई खिलाड़ी नहीं बचा',

    // ---- gulam chor rules & tips ----
    'The goal': 'उद्देश्य',
    'Making pairs': 'जोड़ियाँ बनाना',
    'Pairs at the deal': 'बँटवारे की जोड़ियाँ',
    'Out and safe': 'बाहर और सुरक्षित',
    'The hidden card': 'छिपा पत्ता',
    'The J♠ opening (variant)': 'J♠ शुरुआत (वेरिएंट)',
    Scoring: 'अंक',
    'End a round with no cards, or hold the fewest when it ends. Whoever is still holding cards when everyone else is out is the Gulam Chor and takes the point.':
      'राउंड बिना पत्तों के खत्म करें, या खत्म होते समय सबसे कम रखें। जब सबके पत्ते खत्म हों और आपके हाथ में पत्ते बचे हों, वही असली गुलाम चोर है और अंक उसी को।',
    'Draw one card from the player on your right — the Draw button names them. On a manual table a matching draw stops the turn: slap the pair down, or keep the card buried in your hand.':
      'दाईं ओर के खिलाड़ी से एक पत्ता खींचें — Draw बटन में उनका नाम आता है। मैनुअल टेबल पर मिलता-जुलता खींचा पत्ता बारी रोक देता है: जोड़ी रखें, या पत्ते को हाथ में दबाएँ।',
    'A pair is two cards of one rank, and on a manual table it is YOUR move. Tap two of a kind in your hand to slap them down; a matching draw opens the same decision face to face. Four of a kind lays two pairs. Prefer the old pace? Switch Pairing to Automatic in the lobby and pairs form the instant they match.':
      'जोड़ी यानी एक ही रैंक के दो पत्ते, और मैनुअल टेबल पर वह आपकी चाल है। हाथ के दो एक जैसे पत्तों पर टैप करें; मिलता-जुलता खींचा पत्ता वही फैसला सामने रखता है। चार एक जैसे की दो जोड़ियाँ। पुरानी रफ्तार पसंद? लॉबी में Pairing ऑटो करें और जोड़ियाँ खींचते ही बनती हैं।',
    'Before the first draw, everyone lays down pairs already in their hand. A table that opens with a dozen pairs on it is normal.':
      'पहली खींच से पहले, सब अपने हाथ की पहले से मौजूद जोड़ियाँ रखें। टेबल दर्जन जोड़ियों से खुले तो यह सामान्य है।',
    'Empty your hand and you are out and safe for the rest of the round. You are dealt back in at the next round.':
      'हाथ खाली करें और आप बाहर — पूरे राउंड सुरक्षित। अगले राउंड में फिर हाथ मिलता है।',
    'One card leaves the deck face down — classically a jack; “Random card” (julaamchor) hides any card. It is revealed when the round ends.':
      'एक पत्ता उलटा निकाला जाता है — परंपरा से घोंसला; “Random card” (जुलामचोर) कोई भी पत्ता छिपाता है। राउंड खत्म होने पर वह खुलता है।',
    'With “Opening: J♠ dealt” nothing is removed: all 52 cards go out, the holder of the jack of spades discards it face up and opens, and play starts at their right. Three jacks stay in play — two will pair, one never does — and that odd jack decides the round exactly like the hidden card does.':
      '“Opening: J♠ dealt” में कुछ नहीं हटता: सब ५२ पत्ते बँटते हैं, घोंसले वाला उसे उल्टा फेंककर खेल खोलता है, और बारी उसके दाईं ओर से शुरू। तीन घोंसले खेल में रहते हैं — दो जोड़ी बनाएँगे, एक कभी नहीं — और वह इकलौता घोंसला छिपे पत्ते की तरह ही राउंड तय करता है।',
    'The Gulam Chor gets 1 point, everyone else 0. After the chosen rounds (1, 3 or 5), fewest points wins the match.':
      'गुलाम चोर को १ अंक, सबको ०। चुने राउंडों (१, ३ या ५) पर सबसे कम अंक मैच जीतता है।',
    'One card decides every round: the hidden card removes a copy, so its rank is left with a single leftover that no draw can ever pair. Whoever holds it when the dust settles is the Gulam Chor.':
      'एक पत्ता हर राउंड तय करता है: छिपा पत्ता एक नकल हटा देता है, तो उस रैंक का एक अकेला बचता है जो किसी खींच में जोड़ी नहीं बना सकता। धूल बिठते समय जो उसे थामे वह गुलाम चोर।',
    'Count in the open. Piles and pair announcements are public — a rank whose copies keep surfacing without a fourth is the hidden rank, and its leftover singleton is the doom you are steering around.':
      'खुले में गिनें। जोड़ियाँ और घोषणाएँ सार्वजनिक हैं — जिस रैंक की नकलें बार-बार आएँ और चौथी न आए, वही छिपा रैंक; उसका इकलौता बचा पत्ता वही विपत्ति है जिससे आप बच रहे हैं।',
    'If the odd card is yours, thin is fast. It can leave your hand only by being picked, and a pick finds it with odds of one in n — so a thinner hand hands the doom on sooner. Do not fear being drawn from.':
      'अगला पत्ता आपके हाथ में हो तो पतला यानी तेज़। वह केवल चुने जाने पर हाथ से जाता है, और चयन उसे एक/n संभावना से पाता है — इसलिए पतला हाथ विपत्ति जल्दी थमाता है। खींचे जाने से न डरें।',
    'A buried pair is a bomb. Keep a drawn match and later slap four of a kind in one move — two pairs, four cards gone, and the table never saw it coming.':
      'दबाई जोड़ी बम है। खींची नकल सहेजकर रखें और बाद में चार एक जैसे एक ही चाल में रखें — दो जोड़ियाँ, चार पत्ते गए, और टेबल को पता ही नहीं चला।',

    // ---- badam saat rules & tips ----
    'Building the rows': 'पंक्तियाँ बनाना',
    'The opening': 'शुरुआत',
    'Be the first to play every card. Whoever goes out scores zero for the deal; everyone else adds up the cards left in hand as penalty points. Lowest total after the chosen deals wins the match.':
      'सब पत्ते सबसे पहले खेलने वाला जीतता है। जो बाहर निकलता है उसे इस बँटवारे में शून्य; बाकी सब अपने हाथ में बचे पत्तों को पेनल्टी अंक जोड़ते हैं। चुने बँटवारे बाद सबसे कम कुल जीतता है।',
    'All 52 cards are dealt — thirteen each at a four-handed table. Whoever holds the 7 of hearts must play it first; it opens the hearts row.':
      'सब ५२ पत्ते बँटते हैं — चार लोगों की टेबल पर बारह-बारह। जिसके हाथ में दिलों का ७ हो उसे पहले वही खेलना होगा; वह दिलों की पंक्ति खोलता है।',
    'Each suit grows outward from its seven, one rank at a time — down to the ace, up to the king. A card is playable only as the next rank at either end of its row, or as a seven opening a fresh suit.':
      'हर suit अपने सातवें से बाहर बढ़ता है, एक रैंक धीरे-धीरे — एस तक नीचे, किंग तक ऊपर। पत्ता तभी खेलते हैं जब वह पंक्ति के किसी सिरे पर अगला रैंक हो, या नया suit खोलने वाला सातवाँ हो।',
    'If any card in your hand fits a row, you must play one — and you choose which. Only when nothing fits may you pass.':
      'अगर हाथ का कोई पत्ता पंक्ति में फिट होता है तो उसे खेलना होगा — और कौन, यह आप चुनते हैं। कुछ भी न फिट हो तभी पास।',
    'Caught holding cards: the ace counts 1, numbers face value, picture cards 10 each — or 11 / 12 / 13 if the table chose strict ranks. A stranded king hurts.':
      'हाथ में पत्ते पकड़े गए: एस का १, अंक जितने उतने, फेस कार्ड प्रत्येक १० — या टेबल ने सख्त रैंक चुना हो तो ११/१२/१३। हाथ में अटका किंग तकलीफदेह।',
    'Hold your sevens unless a row is waiting behind one. A seven opens a suit for everyone — playing it early hands the whole table two new ends to build on.':
      'सातवें सहेजकर रखें जब तक पंक्ति उनके लिए राह न देख रही हो। सातवाँ सबके लिए suit खोलता है — जल्दी खेलना पूरे टेबल को दो नए सिरे थमाता है।',
    'Block the ends. A card sitting at a row edge freezes everything beyond it: the 6 of diamonds keeps every low diamond off the table until it moves.':
      'सिरे बंद करें। पंक्ति के सिरे पर बैठा पत्ता आगे सब रोक देता है: हीरों का ६ हर नीचे का हीरा टेबल पर आने नहीं देता जब तक वह न हिले।',
    'Read the passes. A pass tells you which rank is holding a hand hostage — that suit is locked, and you may as well start dumping into it.':
      'पास पढ़ें। पास बताता है कौन-सा रैंक हाथ को बंधक रखे है — वह suit बंद है, और फिर भी उसमें पत्ता डालना ही बेहतर।',
    'Down to two cards? Stop optimising and dump your point cards. A king left in hand at the end costs more than the tempo you saved.':
      'दो पत्ते बचे? ऑप्टिमाइज़ करना छोड़ो और अंक वाले पत्ते डालो। अंत में हाथ में बचा किंग बचाई रफ्तार से महँगा पड़ता है।',

    // ---- events ----
    'Round {n} dealt': 'राउंड {n} बँटा',
    '{name} is out and safe': '{name} बाहर और सुरक्षित',
    '{name} made a pair of {rank}s': '{name} ने {rank} की जोड़ी बनाई',
    '{name} drew from {from}': '{name} ने {from} से खींचा',
    '{name} discarded the J♠ and opened': '{name} ने J♠ फेंककर खेल खोला',
    '{name} is the Gulam Chor!': '{name} गुलाम चोर है!',
    'Round voided ({reason}) — will be redealt': 'राउंड रद्द ({reason}) — फिर बँटेगा',
    'Match ended — not enough connected players': 'मैच खत्म — जुड़े खिलाड़ी कम हैं',
    'Deal {n} — all 52 cards dealt': 'बँटवारा {n} — सब ५२ पत्ते बँटे',
    '{name} played {card}': '{name} ने {card} खेला',
    '{name} passed': '{name} ने पास किया',
    '{name} went out — 0 this deal': '{name} बाहर — इस बँटवारे में ०',

    // ---- templates ----
    'Waiting for {name}…': '{name} का इंतज़ार…',
    'Your hand · {n}': 'आपका हाथ · {n}',
    "{name}'s hand · pick one": "{name} का हाथ · एक चुनें",
    'Pairs on the table · {n}': 'टेबल पर जोड़ियाँ · {n}',
    'Winner: {name}': 'विजेता: {name}',
    'Deal {n} — cards left in hand': 'बँटवारा {n} — हाथ में बचे पत्ते',
    'Connection issue: {err}': 'कनेक्शन में दिक्कत: {err}',
    'Table {code} is open — share the code with your friends':
      'टेबल {code} खुला है — कोड दोस्तों को बताएं',
    'Table {code} is open — tap the code to copy an invite link':
      'टेबल {code} खुला है — कोड पर टैप करके आमंत्रण लिंक कॉपी करें',
    'Could not open the table: {err}': 'टेबल नहीं खोल सके: {err}',
    'Joining table {code}…': 'टेबल {code} में शामिल हो रहे हैं…',
    'Could not join: {err}': 'जुड़ नहीं सके: {err}',
    'Code: {code}': 'कोड: {code}',
    '{game} — how to play': '{game} — कैसे खेलें',
    '{noun} {a} / {b}': '{noun} {a} / {b}',
    '{noun} {a} · to {b} points': '{noun} {a} · {b} अंकों तक',
    '{score} {unit}': '{score} {unit}',
    'Need at least {n} players': 'कम से कम {n} खिलाड़ी चाहिए',
    'Table is full ({n} players)': 'टेबल भरी है ({n} खिलाड़ी)',
    'Deal {n} — thirteen cards each': 'बँटवारा {n} — प्रत्येक को तेरह पत्ते',
    '{name} cut the trump: {suit}': '{name} ने ट्रम्प काटा: {suit}',
    '{name} took the trick': '{name} ने चाल जीती',
    'Deal tied — no points': 'बँटवारा बराबरी — अंक नहीं',
    '{team} took the deal — {tens} tens': '{team} ने बँटवारा जीता — {tens} टेस',
    'Match tied': 'मैच बराबरी',
    '{team} won the match': '{team} ने मैच जीता',
    'Table options': 'टेबल विकल्प',
    'Four players, two teams: you and the seat opposite are partners.':
      'चार खिलाड़ी, दो टीमें: आप और सामने की कुर्सी साथी हैं।',
    'Your turn — play a card': 'आपकी बारी — एक पत्ता खेलें',
    'The trick': 'चाल',
    'Trump: {suit}': 'ट्रम्प: {suit}',
    'Trump not yet cut — the first slack card decides it':
      'ट्रम्प अभी नहीं कटा — पहला छूटा पत्ता तय करता है',
    Teams: 'टीमें',
    '{tens} tens · {tricks} tricks': '{tens} टेस · {tricks} चालें',
    'No cards — the deal is running': 'पत्ते खत्म — बँटवारा चल रहा है',
    'Whitewash — all thirteen tricks!': 'व्हाइटवॉश — तेरहों चालें!',
    'Mendikot — all four tens!': 'मेनिकोट — चारों टेस!',
    'deals won': 'बँटवारे जीते',
    'Trump (hukum)': 'ट्रम्प (हुकम)',
    'Cut — first slack card sets trump': 'कट — पहला छूटा पत्ता ट्रम्प तय करता है',
    'Drawn card before the deal': 'बँटवारे से पहले खींचा पत्ता',
    '{name} joined': '{name} जुड़ा',
    '{name} left': '{name} चला गया',
    '{name} is away — auto-passed': '{name} कनेक्शन से गया — अपने आप पास किया',
    '{name} is away — auto-drew': '{name} कनेक्शन से गया — अपने आप पत्ता खींचा',
    '{name} is away — auto-called': '{name} कनेक्शन से गया — अपने आप चैलेंज किया',
    '{name} is away — auto-moved': '{name} कनेक्शन से गया — अपने आप चाल चली',
    'Need at least 2 players': 'कम से कम २ खिलाड़ी चाहिए',
    'Action rejected ({reason})': 'क्रिया अस्वीकार ({reason})',
  },
};

const STORAGE_KEY = 'savangadi-lang';
let lang = 'en';

export function getLang() {
  return lang;
}

/** Switch language; unknown codes fall back to English. */
export function setLang(next) {
  lang = DICT[next] ? next : 'en';
  try {
    globalThis.localStorage?.setItem(STORAGE_KEY, lang);
  } catch {
    /* private mode: language stays for this session only */
  }
  return lang;
}

/** Read the stored language once at boot. */
export function loadLang() {
  try {
    const stored = globalThis.localStorage?.getItem(STORAGE_KEY);
    if (DICT[stored]) lang = stored;
  } catch {
    /* storage unavailable: English it is */
  }
  return lang;
}

/** Translate a source string; English passes through untouched. */
export function t(text) {
  if (lang === 'en' || typeof text !== 'string') return text;
  return DICT[lang][text] ?? text;
}

/** Translate an interpolated template, then substitute {placeholders}. */
export function tVar(template, vars) {
  return t(template).replace(/\{(\w+)\}/g, (m, k) => (k in vars ? String(vars[k]) : m));
}