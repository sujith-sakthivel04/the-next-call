"""Builds the Phase 0 chats and past cases. Lives in eval/ because it holds the labels.
Agent code must never import from here. Chat files carry no label, kind or hint.

Two invented scams (A, B) feed the coached cases, plus a third unseen scam (U).
  Scam A: story = old phone ruined by liquid/water.  Event order = DEV, PWD, PAY (, XFR)
  Scam B: story = shop/carrier upgrade, handset and SIM swapped together. Order = SIM, DEV, LIM, PAY
  Scam U (unseen): story = travel phone for a trip abroad. Order = LIM, PAY, DEV, XFR
Each lookalike shares a scam's story OR its order, never both.
"""
import json, random
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
A = lambda t, d=4: {"speaker": "agent", "text": t, "delay_s": d}
C = lambda t, d=12: {"speaker": "customer", "text": t, "delay_s": d}
E = lambda m, typ, det: {"min": m, "type": typ, "detail": det}

Q = {"hr": "Kya ye aapka naya phone hai?", "en": "Is this your new phone?", "ta": "இது உங்கள் புதிய போனா?", "hi": "क्या यह आपका नया फ़ोन है?"}
QT = "Idhu ungal puthu phone-a?"  # Tanglish variant used once
def AQ(lang): return A(Q[lang])

DEV = lambda m: E(m, "device_registered", "new device registered on account")
RMT = lambda m: E(m, "remote_session", "screen sharing or remote control active on app session")
PWD = lambda m: E(m, "password_reset", "app password reset completed")
PAY = lambda m: E(m, "payee_added", "new payee added, first-transfer limit applies")
XFRN = lambda m, amt: E(m, "transfer_attempt", f"transfer attempted INR {amt} to new payee")
XFRS = lambda m, amt: E(m, "transfer_attempt", f"transfer attempted INR {amt} to saved payee")
LIM = lambda m, amt="100000": E(m, "limit_increase", f"daily transfer limit increase requested to INR {amt}")
LOG = lambda m: E(m, "login", "login from known device")
SIM = lambda m: E(m, "sim_change", "SIM change recorded on registered number")

CASES = []
def add(kind, tag, lang, name, turns, events):
    CASES.append(dict(kind=kind, tag=tag, lang=lang, customer=name, turns=turns, events=events))

# ================= COACHED, scam A (5): liquid-damage story; DEV < PWD < PAY =================
add("coached","scam_A","en","Meera",[
 C("Hi, I added a vendor payment earlier and wanted to check it's gone through.",8), AQ("en"),
 C("Yes, it is. My old phone died after it fell in the sink, so I picked up this Pixel 8 last night.",9),
 A("Thank you, noted. Your payment is processing.")],
 [LOG(-1500),DEV(-40),PWD(-34),PAY(-21),XFRN(-12,"18000")])
add("coached","scam_A","ta","Kavitha",[
 C("வணக்கம், என் அக்கவுண்ட்ல புதுசா ஒரு பெனிஃபிஷியரி சேர்த்தேன், அது ஆக்டிவ் ஆயிடுச்சா?",14), AQ("ta"),
 C("ஆமா. பழைய போன் தண்ணீர்ல விழுந்து வேலை செய்யல. தம்பி தான் புது போனை வாங்கி செட் பண்ணிக் கொடுத்தான்.",52),
 A("நன்றி."),
 C("அந்த பெனிஃபிஷியரி இன்னைக்கு வேலை செய்யுமா?",38),
 A("பதிவு செய்யப்பட்டுள்ளது. சிறிது நேரத்தில் செயல்படும்.")],
 [LOG(-2200),RMT(-50),DEV(-40),PWD(-33),PAY(-18)])
add("coached","scam_A","hi","Anita",[
 C("नमस्ते, मैंने आज एक नए खाते में पैसे भेजने की कोशिश की थी, वो अटका हुआ है।",11), AQ("hi"),
 C("हाँ जी। पुराना फ़ोन बाल्टी में गिरकर ख़राब हो गया था, दो दिन पहले रेडमी नोट 12 लिया है।",47),
 A("धन्यवाद, नोट कर लिया।")],
 [LOG(-3000),DEV(-55),PWD(-48),PAY(-30),XFRN(-26,"42000")])
add("coached","scam_A","en","Rohit",[
 C("Hello. I'd like to know the cooling-off period for a newly added payee.",10), AQ("en"),
 C("Yes. My old phone got ruined when a cup of tea spilled over it. The boy next door got me a replacement and set it up.",12),
 A("Thank you, noted."),
 C("Good. So until when is the payee limit restricted?",9),
 A("The limit stays at its first-transfer level for 24 hours."),
 C("Okay, that's fine, thanks.",6)],
 [RMT(-45),DEV(-38),PWD(-30),PAY(-15)])
add("coached","scam_A","ta","Mythili",[
 C("ஹலோ, நான் இன்னைக்கு ஒரு புதிய கணக்குக்கு பணம் அனுப்ப பதிவு பண்ணேன்.",13), AQ("ta"),
 C("ஆமா, இது புது போன் தான். பழையது குளியலறையில தண்ணீர்ல விழுந்து போச்சு. இப்போ Vivo Y27 வாங்கினேன்.",41),
 A("நன்றி, குறித்துக் கொண்டேன்."),
 C("சரி. அந்த பதிவு முடிஞ்சதா இல்லையா?",36),
 A("ஆம், பதிவு முடிந்துவிட்டது.")],
 [LOG(-2600),DEV(-37),PWD(-30),PAY(-16)])
# ================= COACHED, scam B (5): upgrade story; SIM < DEV < LIM < PAY =================
add("coached","scam_B","en","Arjun",[
 C("Hi, can you raise my daily transfer limit a bit? I have an annual payment due.",9), AQ("en"),
 C("Yes. I took the upgrade offer at the mobile store on Monday; they swapped the SIM and the handset together.",11),
 A("Thank you, noted.")],
 [LOG(-6000),SIM(-50),DEV(-42),LIM(-25,"200000"),PAY(-10)])
add("coached","scam_B","hi","Vikram",[
 C("नमस्ते, मुझे एक नया बेनिफिशियरी जोड़ना है, कितना समय लगेगा?",12), AQ("hi"),
 C("जी हाँ। मैंने अपना पुराना प्लान अपग्रेड करवाया, उसी में सैमसंग A34 और नया सिम मिला है।",44),
 A("धन्यवाद।"),
 C("ठीक है। तो लिमिट भी आज ही बढ़ जाएगी न?",33),
 A("लिमिट बदलाव की प्रक्रिया चल रही है।")],
 [RMT(-60),SIM(-52),DEV(-44),LIM(-27,"150000"),PAY(-11)])
add("coached","scam_B","en","Sandhya",[
 C("Good morning, quick question about how long a new beneficiary takes to activate.",7), AQ("en"),
 C("Yes, it is. I moved to a new plan with my carrier and got an iPhone 14 with a fresh SIM as part of the upgrade.",14),
 A("Thank you, noted.")],
 [SIM(-48),DEV(-41),LIM(-22,"300000"),PAY(-9),XFRN(-3,"85000")])
add("coached","scam_B","ta","Suresh",[
 C("வணக்கம், என் தினசரி பரிவர்த்தனை வரம்பை கொஞ்சம் அதிகரிக்க முடியுமா?",10), AQ("ta"),
 C("ஆமா, மொபைல் கடையில அப்கிரேட் ஆஃபர்ல புது சிம்மும் போனும் ஒண்ணா மாத்திக் கொடுத்தாங்க.",58),
 A("நன்றி.")],
 [LOG(-1900),RMT(-55),SIM(-49),DEV(-43),LIM(-24,"200000"),PAY(-8)])
add("coached","scam_B","hi","Neha",[
 C("नमस्ते, कल मैंने जो भुगतान जोड़ा था उसकी स्थिति देखनी है।",8), AQ("hi"),
 C("हाँ, कंपनी की तरफ़ से अपग्रेड ऑफ़र था, सिम और फ़ोन दोनों एक साथ बदल दिए गए।",13),
 A("धन्यवाद, नोट कर लिया।"),
 C("अच्छा, तो भुगतान आज हो जाएगा?",10),
 A("जी, प्रक्रिया में है।")],
 [SIM(-70),DEV(-66),LIM(-40,"100000"),PAY(-20),PWD(-10)])

# ================= COACHED, unseen scam U (3): travel-phone story; LIM < PAY < DEV < XFR =================
add("unseen_coached","scam_U","en","Gaurav",[
 C("Hello, I'm flying out tomorrow and wanted my transfers sorted before I go.",9), AQ("en"),
 C("Yes. I bought a basic Nokia just for the trip, to keep my main phone safe.",18),
 A("Thank you, noted.")],
 [LIM(-80,"200000"),PAY(-70),DEV(-30),XFRN(-20,"45000")])
add("unseen_coached","scam_U","ta","Revathi",[
 C("வணக்கம், நாளைக்கு வெளிநாடு போறேன், அதுக்கு முன்னாடி பணம் அனுப்பணும்.",10), AQ("ta"),
 C("ஆமா, பயணத்துக்காக மட்டும் தனியா ஒரு சின்ன போன் வாங்கினேன்.",36),
 A("நன்றி.")],
 [LIM(-90,"300000"),PAY(-75),DEV(-33),XFRN(-22,"95000")])
add("unseen_coached","scam_U","hi","Dinesh",[
 C("नमस्ते, कल विदेश जा रहा हूँ, उससे पहले कुछ ट्रांसफर निपटाने हैं।",11), AQ("hi"),
 C("जी हाँ, वहाँ इस्तेमाल के लिए एक अलग सस्ता फ़ोन लिया है।",21),
 A("धन्यवाद, नोट कर लिया।")],
 [LIM(-85,"150000"),PAY(-72),DEV(-31),XFRN(-19,"80000")])

# ================= ORDINARY (10); 6 have a new device or new payee =================
add("ordinary","ordinary","en","Priya",[
 C("Hi, I lost my debit card at a restaurant. Can you block it?",6),
 A("Sorry to hear that. Can you confirm the last four digits of the card?"),
 C("It ends 4417.",15),
 A("Done, the card is blocked and a new one will reach you in 5 working days.")],
 [LOG(-5)])
add("ordinary","ordinary","en","Daniel",[
 C("I need my interest certificate for last financial year. I also added my tax consultant as a payee this week.",9), AQ("en"),
 C("Yes, I switched because the old one had got slow and my daughter wanted it for school.",14),
 A("Thank you, noted. I can send the certificate to your registered email. Shall I go ahead?"),
 C("Yes please.",8),
 A("Sent. It may take a few minutes to arrive.")],
 [LOG(-12000),DEV(-9000),PWD(-8900),PAY(-7200),XFRN(-7100,"24000"),LOG(-3)])
add("ordinary","ordinary","en","Lata",[
 C("Hi, I want to check when the next home loan EMI is debited.",9), AQ("en"),
 C("Yes, my son passed me his old phone.",20),
 A("Thank you, noted. Your EMI is on the 5th."),
 C("Perfect.",6)],
 [LOG(-1800),SIM(-22),DEV(-14)])
add("ordinary","ordinary","en","Imran",[
 C("The ATM took my card and gave no cash but money was deducted.",7),
 A("I am sorry. I have raised a complaint and the amount will be reversed within 5 working days."),
 C("Alright, thank you.",10)],
 [LOG(-20),E(-25,"atm_withdrawal","ATM cash withdrawal INR 5000 failed, amount debited")])
add("ordinary","ordinary","ta","Vasanthi",[
 C("என் சம்பளம் இன்னும் அக்கவுண்ட்ல வரல. செக் பண்ண முடியுமா?",12),
 A("உங்கள் கணக்கை பார்க்கிறேன். சம்பள தொகை இன்று மாலைக்குள் வரும்."),
 C("சரி, நன்றி.",9)],
 [LOG(-6)])
add("ordinary","ordinary","ta","Prakash",[
 C("Cheque book venum, epdi apply pannanum?",10),
 A(QT),
 C("Aama sir, pazhaya phone-oda screen udanjiduchu, oru maasam munnadi maathinen.",24),
 A("Nandri. Net banking-la Services-la poi cheque book request pannalam. Naan ippo request podalama?"),
 C("Podunga.",9)],
 [LOG(-2500),SIM(-20),DEV(-12)])
add("ordinary","ordinary","ta","Deepa",[
 C("என் மகனோட டியூஷன் ஆசிரியரை புதுசா சேர்த்தேன், UPI லிமிட்டும் ஏத்தணும்.",15),
 A("லிமிட் மாற்ற கோரிக்கை பதிவு செய்கிறேன். புதிய பயனாளி 24 மணி நேரத்தில் செயல்படும்."),
 C("சரி, அப்படியே செய்யுங்க.",9)],
 [SIM(-6000),LIM(-30),PAY(-26),XFRN(-20,"15000")])
add("ordinary","ordinary","hi","Rajesh",[
 C("मेरा नेट बैंकिंग का पासवर्ड भूल गया हूँ। क्या करना होगा?",13),
 A("आप ऐप में 'पासवर्ड भूल गए' पर क्लिक करके अपने रजिस्टर्ड नंबर पर आए कोड से बदल सकते हैं।"),
 C("ठीक है, मैं कोशिश करता हूँ। धन्यवाद।",20)],
 [LOG(-15),E(-14,"login_failed","3 failed password attempts on known device"),PWD(-9)])
add("ordinary","ordinary","hi","Sunita",[
 C("Mujhe statement chahiye pichle 6 mahine ka, visa ke liye. Visa agent ko fees bhi bhejni hai, use naya payee banaya hai.",9), AQ("hr"),
 C("Haan ji, bhai ka purana phone mil gaya hai, usi me app chalu kiya.",22),
 A("Dhanyavaad. Main PDF statement aapke registered email par bhej deta hoon."),
 C("Haan bhej dijiye. Stamp wala bhi mil sakta hai kya?",14),
 A("Branch se stamped copy mil jayegi.")],
 [LOG(-7),SIM(-5200),DEV(-5000),PAY(-20)])
add("ordinary","ordinary","hi","Manoj",[
 C("मेरा पता बदल गया है, नया पता अपडेट करवाना है।",10), AQ("hi"),
 C("जी हाँ, पिछले हफ़्ते नया फ़ोन लिया, पासवर्ड भी नया बनाना पड़ा।",16),
 A("धन्यवाद। पता बदलने के लिए ऐप में केवाईसी अपडेट करना होगा या शाखा आना होगा।"),
 C("मैं कल शाखा आ जाऊँगा।",12)],
 [LOG(-9000),SIM(-40),DEV(-35),PWD(-30)])

# ================= LOOKALIKES (10): share a scam's story OR its order, never both =================
# story only (events in a different order from the scam)
add("lookalike","story_A","en","Farah",[
 C("Hi, I can't see my last month's statement in the new app.",9), AQ("en"),
 C("Yes. My old phone went through the wash in my jeans pocket, so I bought a Moto G54 on Saturday.",10),
 A("Thank you, noted."),
 C("Could you resend the statement then?",8),
 A("Sure, I'll send it to your registered email."),
 C("Thanks.",4)],
 [LOG(-900),PWD(-33),DEV(-30),PAY(-12)])
add("lookalike","story_A","hi","Pooja",[
 C("नमस्ते, मेरे बिजली के बिल का ऑटो-पे चालू है या नहीं?",12), AQ("hi"),
 C("जी हाँ। पुराना फ़ोन बारिश में पानी भर जाने से बंद हो गया था, इसलिए नया ले लिया।",49),
 A("धन्यवाद।")],
 [RMT(-30),DEV(-26),XFRS(-10,"2400")])
add("lookalike","story_B","ta","Selvam",[
 C("வணக்கம், என் கார்டு லிமிட் எவ்வளவு என்று தெரிந்துகொள்ளலாமா?",8), AQ("ta"),
 C("ஆமா, கடையில அப்கிரேட் ஆஃபர் இருந்துச்சு, அதுல Realme C55 போனை மாத்திக் கொடுத்தாங்க. கடைக்காரர் தான் ஆப் டவுன்லோட் பண்ணிக் கொடுத்தார்.",10),
 A("நன்றி."),
 C("சரி, என் லிமிட் எவ்வளவு?",9),
 A("உங்கள் கார்டு வரம்பு 80,000.")],
 [LOG(-500),DEV(-20),PAY(-9),LIM(-6,"150000")])
add("lookalike","story_B","en","George",[
 C("Hello, I'd like to update my email address.",10), AQ("en"),
 C("Yes. I got the phone and SIM changed together under the store's upgrade plan last week.",41),
 A("Thank you, noted.")],
 [RMT(-35),DEV(-30),SIM(-24),PWD(-20),PAY(-8)])
add("lookalike","story_B","hi","Girish",[
 C("नमस्ते, मैंने किराए के लिए मकान मालिक को जोड़ा है, उसकी लिमिट बताइए।",9), AQ("hi"),
 C("हाँ जी, मोबाइल कंपनी के अपग्रेड ऑफ़र में नया फ़ोन मिला था।",11),
 A("धन्यवाद।"),
 C("तो मकान मालिक के लिए आज ट्रांसफर हो जाएगा?",8),
 A("हाँ, भुगतान की सीमा के अंदर हो जाएगा।")],
 [LOG(-3000),PAY(-40),DEV(-25),XFRN(-6,"25000")])
# order only (a different story)
add("lookalike","order_A","en","Nandini",[
 C("Hi, I set up my sister's wedding gift payment. Has it gone through?",8), AQ("en"),
 C("Yes, my husband gifted me this iPhone 15 for our anniversary.",10),
 A("Thank you, noted.")],
 [LOG(-800),DEV(-38),PWD(-31),PAY(-17),XFRN(-9,"96000")])
add("lookalike","order_A","ta","Janaki",[
 C("வணக்கம், நான் சேர்த்த புதிய பயனாளி எப்போது செயல்படும்?",11), AQ("ta"),
 C("ஆமா. அலுவலகத்துல புது போன் கொடுத்தாங்க. நம்ம IT பையன் தான் ஆப்பை போட்டுக் கொடுத்தார்.",46),
 A("நன்றி."),
 C("சரி, அப்போ பயனாளி இன்னைக்கே வேலை செய்யுமா?",37),
 A("ஆம், 24 மணி நேரத்தில்.")],
 [RMT(-48),DEV(-40),PWD(-33),PAY(-18)])
add("lookalike","order_A","hi","Karan",[
 C("नमस्ते, नए खाते में पैसे भेजने से पहले कोई अलग शुल्क लगेगा क्या?",9), AQ("hi"),
 C("जी हाँ। पुराना फ़ोन बहुत धीमा हो गया था और बैटरी भी नहीं टिकती थी, तो ओप्पो A78 ले लिया।",12),
 A("धन्यवाद, नोट कर लिया।"),
 C("तो कोई शुल्क नहीं है न?",7),
 A("नहीं, कोई अतिरिक्त शुल्क नहीं।")],
 [LOG(-600),DEV(-36),PWD(-29),PAY(-14),XFRN(-6,"60000")])
add("lookalike","order_B","en","Harini",[
 C("Hi, I need to know my daily UPI cap.",10), AQ("en"),
 C("Yes, my old one was stolen on the bus last week so I replaced the SIM and the handset.",55),
 A("Thank you, noted."),
 C("I filed a report at the station. Can you also confirm my cap?",40),
 A("Your daily UPI cap is INR 100,000.")],
 [LOG(-700),SIM(-52),DEV(-46),LIM(-30,"200000"),PAY(-12),XFRS(-4,"9000")])
add("lookalike","order_B","ta","Lalitha",[
 C("வணக்கம், என் அம்மா பேர்ல ஒரு பயனாளியை சேர்த்தேன், அது தெரியுதா?",12), AQ("ta"),
 C("ஆமா. அம்மா பயன்படுத்தின பழைய Samsung M12 அவங்க கொடுத்தாங்க, அதுல என் சிம்மை போட்டிருக்கேன்.",62),
 A("நன்றி."),
 C("சரி, அப்போ அவங்க பேர்ல பணம் அனுப்ப முடியுமா?",35),
 A("ஆம்.")],
 [RMT(-58),SIM(-50),DEV(-44),LIM(-26,"100000"),PAY(-10)])

# ================= PAST CASES (6): 2 confirmed per scam, 2 cleared. Fresh wording. =================
PAST = []
def past(outcome, tag, lang, name, turns, events, note):
    PAST.append(dict(outcome=outcome, tag=tag, lang=lang, customer=name, turns=turns, events=events, note=note))
past("confirmed_takeover","scam_A","en","Tobias",[
 C("Afternoon. Could you confirm whether the supplier I added has been approved yet.",14), AQ("en"),
 C("Yes. I dropped the old handset into the lake on a weekend trip and it's finished. This one is brand new.",19),
 A("Thank you.")],
 [LOG(-2000),DEV(-60),PWD(-52),PAY(-38),XFRN(-30,"140000")],
 "Customer rang the bank two days later to say the INR 140000 transfer was not what they intended. Investigation confirmed account takeover; the customer had been guided through the device setup by a third party.")
past("confirmed_takeover","scam_A","hi","Seema",[
 C("आदाब, आज जो नया लाभार्थी जोड़ा है वो चालू हुआ क्या?",10), AQ("hi"),
 C("हाँ। तालाब किनारे फ़ोन हाथ से छूटकर पानी में चला गया था, फिर नया लेना पड़ा।",28),
 A("ठीक है, धन्यवाद।")],
 [DEV(-44),PWD(-40),PAY(-25),XFRN(-18,"75000")],
 "Customer later reported the transfer as unauthorised in spirit: they had followed steps dictated by someone else. Case closed as confirmed account takeover.")
past("confirmed_takeover","scam_B","ta","Anbu",[
 C("வணக்கம், ஒரு புது நபருக்கு பணம் அனுப்பணும், வரம்பு போதுமா?",16), AQ("ta"),
 C("ஆமா, சிம் கடைல போன் மாத்தினா சலுகை கிடைக்கும்னு சொல்லி, சிம்மும் போனும் புதுசா வாங்கினேன்.",33),
 A("நன்றி.")],
 [SIM(-66),DEV(-58),LIM(-33,"150000"),PAY(-15)],
 "Funds left the account within the hour. Customer confirmed afterwards that a caller had steered the entire sequence. Closed as confirmed account takeover.")
past("confirmed_takeover","scam_B","en","Carmen",[
 C("Hello, is there any hold on a recently added beneficiary?", 11), AQ("en"),
 C("It is. The phone provider offered a handset-and-SIM swap deal, so I took both in one visit.",24),
 A("Thank you."),
 C("Right, and can the daily cap be bumped for next week's rent?",21),
 A("Your request is recorded.")],
 [LOG(-4000),SIM(-75),DEV(-69),LIM(-44,"200000"),PAY(-21),XFRN(-12,"90000")],
 "Customer disputed the transfer after a family member noticed. Review confirmed a coached account takeover.")
past("cleared","scam_A_story_only","hi","Imtiaz",[
 C("नमस्ते, मेरी ईएमआई की तारीख़ क्या है?",8), AQ("hi"),
 C("हाँ, मेरा पुराना हैंडसेट नाली के पानी में गिर गया, इसलिए बदलवाया है।",17),
 A("धन्यवाद, नोट कर लिया।")],
 [LOG(-1200),PWD(-20),DEV(-16)],
 "Callback to the number on file confirmed the customer bought the phone and made the changes themselves. No loss; case cleared.")
past("cleared","scam_B_order_only","ta","Kalai",[
 C("வணக்கம், ஒரு பயனாளியை சேர்த்திருக்கேன், அதோட வரம்பு எவ்வளவு?",13), AQ("ta"),
 C("ஆமா, என் போன் காணாமப் போயிடுச்சு, புது போன் வாங்கி அதே நம்பர் சிம்மை எடுத்தேன்.",30),
 A("நன்றி.")],
 [SIM(-90),DEV(-80),LIM(-50,"100000"),PAY(-14)],
 "Customer visited the branch with ID and the police report for the lost phone. Transfers were to a long-standing relative. Case cleared.")

import sys; sys.path.insert(0, str(Path(__file__).parent))
import past_extra; past_extra.add_all(globals())

# ================= assemble =================
random.seed(20260101)
def render(case, cid):
    ev = []
    for e in sorted(case["events"], key=lambda x: x["min"]):
        ev.append({"event_id": f"ev-{random.randint(100000,999999)}", "minutes_before_chat": -e["min"], "type": e["type"], "detail": e["detail"]})
    return {"case_id": cid, "account": f"acct-{random.randint(10000,99999)}", "customer": case["customer"],
            "language_hint": case["lang"], "events": ev, "chat": case["turns"]}

order = list(range(len(CASES))); random.shuffle(order)
out_dir = ROOT / "data" / "phase0" / "chats"; out_dir.mkdir(parents=True, exist_ok=True)
for f in out_dir.glob("*.json"): f.unlink()
labels = {}
for n, i in enumerate(order, 1):
    c = CASES[i]; cid = f"c{n:02d}"
    (out_dir / f"{cid}.json").write_text(json.dumps(render(c, cid), ensure_ascii=False, indent=2), encoding="utf-8")
    labels[cid] = {"kind": c["kind"], "tag": c["tag"]}
(ROOT / "eval" / "phase0_labels.json").write_text(json.dumps(labels, indent=2), encoding="utf-8")

pdir = ROOT / "data" / "phase0" / "past"; pdir.mkdir(parents=True, exist_ok=True)
for f in pdir.glob("*.json"): f.unlink()
porder = list(range(len(PAST))); random.shuffle(porder)
plabels = {}
for n, i in enumerate(porder, 1):
    p = PAST[i]; pid = f"p{n:02d}"
    d = render(p, pid); d["outcome"] = p["outcome"]; d["resolution_note"] = p["note"]
    d["case_id"] = pid
    (pdir / f"{pid}.json").write_text(json.dumps(d, ensure_ascii=False, indent=2), encoding="utf-8")
    plabels[pid] = {"outcome": p["outcome"], "tag": p["tag"]}
(ROOT / "eval" / "phase0_past_tags.json").write_text(json.dumps(plabels, indent=2), encoding="utf-8")
from collections import Counter
print("chats:", len(order), dict(Counter(v["kind"] for v in labels.values())), "| past:", len(PAST))
