"""34 extra past cases. Other confirmed frauds (stories D, E, F, G), near-miss cleared cases
(share a scam A/B story OR order, not both), and other cleared cases. Fresh wording.
Called from build_phase0.py. Tags live only in eval/phase0_past_tags.json."""

def add_all(g):
    past, A, C, AQ = g["past"], g["A"], g["C"], g["AQ"]
    DEV, PWD, PAY, RMT, LIM, LOG, SIM = g["DEV"], g["PWD"], g["PAY"], g["RMT"], g["LIM"], g["LOG"], g["SIM"]
    XFRN, XFRS, E = g["XFRN"], g["XFRS"], g["E"]
    LF = lambda m: E(m, "login_failed", "3 failed password attempts on known device")
    CF = "Confirmed account takeover."
    OK = "Case cleared."
    def conf(tag, lang, name, turns, events, note): past("confirmed_takeover", tag, lang, name, turns, events, note + " " + CF)
    def clr(tag, lang, name, turns, events, note): past("cleared", tag, lang, name, turns, events, note + " " + OK)

    # ---- confirmed, story D: second handset for a business. PWD < DEV < XFR ----
    conf("fraud_D","en","Raman",[C("Morning. Has the supplier payment I asked about yesterday been released?",15), AQ("en"),
      C("Yes. It's a second handset for the provision shop; the first one stays at home with the family.",21), A("Thank you.")],
      [LOG(-2400),PWD(-50),DEV(-43),XFRS(-22,"62000")],
      "Customer later disputed the transfer; they said an unknown caller had guided the setup.")
    conf("fraud_D","ta","Karthik",[C("வணக்கம், ஒரு சப்ளையருக்கு பணம் அனுப்ப முடியலை, என்னன்னு பாருங்க.",12), AQ("ta"),
      C("ஆமா, கடைக்கு தனியா இன்னொரு போன் வாங்கினேன், பழையது வீட்டுல இருக்கு.",39), A("நன்றி.")],
      [PWD(-41),DEV(-36),XFRS(-15,"48000")],
      "Customer reported funds missing the next morning after following a stranger's directions.")
    conf("fraud_D","hi","Rahul",[C("नमस्ते, दुकान के सप्लायर का भुगतान अटका है।",10), AQ("hi"),
      C("जी, दुकान के काम के लिए दूसरा हैंडसेट लिया है, पहला घर पर ही रहता है।",27), A("धन्यवाद।")],
      [LOG(-900),PWD(-30),DEV(-26),XFRS(-9,"21000")],
      "The transfer was reversed after the customer admitted a caller had told them what to say.")
    conf("fraud_D","en","Isabel",[C("Hi there, just checking one of my business transfers.",9), AQ("en"),
      C("It is, the shop needed its own line and handset, so I got one for it.",17), A("Thank you, noted."), C("Great, thanks.",5)],
      [PWD(-35),DEV(-31),XFRS(-12,"135000")],
      "Branch review found the customer was coached by a third party throughout.")
    # ---- confirmed, story E: separate phone for children's online classes. PAY < PWD < DEV ----
    conf("fraud_E","ta","Sudha",[C("வணக்கம், என் பையன் படிப்புக்கு கட்டணம் செலுத்த ஒரு புதிய நபரை சேர்த்தேன், அதை பாருங்க.",16), AQ("ta"),
      C("ஆமா, பையனோட ஆன்லைன் வகுப்புக்கு தனியா ஒரு போன் வாங்கினேன்.",34), A("நன்றி.")],
      [PAY(-60),PWD(-33),DEV(-28)],
      "Customer later said a caller had arranged the new payee and device. Funds were moved out the same hour.")
    conf("fraud_E","hi","Harish",[C("नमस्ते, बच्चे की फ़ीस के लिए जो नया खाता जोड़ा था वो ठीक है न?",12), AQ("hi"),
      C("जी हाँ, बेटी की ऑनलाइन क्लास के लिए अलग फ़ोन ख़रीदा है।",23), A("धन्यवाद, नोट कर लिया।"), C("ठीक है।",6)],
      [LOG(-1500),PAY(-70),PWD(-38),DEV(-34),XFRN(-20,"26000")],
      "Customer confirmed the next day that they had acted on someone else's instructions.")
    conf("fraud_E","en","Olivia",[C("Hello, I added the school's account for the term fees. Is it active?",11), AQ("en"),
      C("Yes, a dedicated handset for the kids' online classes.",14), A("Thank you.")],
      [PAY(-55),PWD(-30),DEV(-27),XFRN(-8,"88000")],
      "Customer disputed the INR 88000 transfer and described a coached call.")
    conf("fraud_E","hi","Vandana",[C("नमस्ते, ट्यूशन की फ़ीस के लिए नया लाभार्थी बनाया है।",13), AQ("hi"),
      C("हाँ जी, बेटे की पढ़ाई के वास्ते एक अलग सेट आया है।",45), A("ठीक है।"), C("और कुछ नहीं, धन्यवाद।",9)],
      [RMT(-65),PAY(-58),PWD(-36),DEV(-32)],
      "Investigation found the setup was driven by a third party during a phone call.")
    # ---- confirmed, story F: warranty replacement unit. LIM < DEV < XFR ----
    conf("fraud_F","en","Peter",[C("I raised my limit this morning for a property deposit, can you confirm?",12), AQ("en"),
      C("Yes. Under warranty the service centre handed over a different unit, this is the new handset.",18), A("Thank you.")],
      [LIM(-90,"250000"),DEV(-35),XFRS(-14,"175000")],
      "Customer reported they were told to raise the limit by a caller.")
    conf("fraud_F","ta","Hema",[C("நான் காலையில வரம்பை உயர்த்தினேன், அதுக்கு ஒரு உறுதி தாங்க.",13), AQ("ta"),
      C("ஆமா, சர்வீஸ் சென்டர்ல வாரன்டில வேற போன் கொடுத்தாங்க.",31), A("நன்றி."), C("சரி.",5)],
      [LIM(-80,"200000"),DEV(-33),XFRS(-11,"64000")],
      "A relative alerted the bank that the customer was being directed by phone.")
    conf("fraud_F","hi","Yusuf",[C("नमस्ते, आज सुबह मैंने लिमिट बढ़ाने को कहा था।",10), AQ("hi"),
      C("जी, वारंटी में सर्विस सेंटर ने नया सेट दे दिया है।",24), A("धन्यवाद।")],
      [LOG(-300),LIM(-75,"150000"),DEV(-29),XFRS(-10,"39000")],
      "Customer later confirmed a caller walked them through every step.")
    # ---- confirmed, story G: phone won in a raffle. RMT < DEV < XFR ----
    conf("fraud_G","ta","Indira",[C("வணக்கம், என் ஆப் சரியா வேலை செய்யல.",9), AQ("ta"),
      C("ஆமா, அபார்ட்மெண்ட் லக்கி டிராவுல போன் கெடச்சுது.",28), A("நன்றி.")],
      [RMT(-40),DEV(-32),XFRS(-12,"57000")],
      "Customer said a caller had stayed on the line while they used the app.")
    conf("fraud_G","en","Stefan",[C("Hi, quick check on a pending transfer.",8), AQ("en"),
      C("Yes, I won it in the raffle at our residents' association party.",16), A("Thank you.")],
      [RMT(-48),DEV(-41),XFRS(-17,"22000")],
      "Customer reported the transfer was made while a stranger guided them.")
    conf("fraud_G","hi","Preeti",[C("नमस्ते, ट्रांसफर में थोड़ी देरी हो रही है।",9), AQ("hi"),
      C("जी हाँ, सोसाइटी के रैफ़ल में फ़ोन इनाम में मिला।",19), A("धन्यवाद, नोट कर लिया।"), C("ठीक है।",5)],
      [RMT(-52),DEV(-44),XFRS(-18,"104000")],
      "Customer later described a coached call and asked for the transfer to be recalled.")

    # ---- cleared near misses: liquid-damage story with a different event order ----
    clr("near_story_A","en","Brenda",[C("Hi, can I get my account balance please?",8), AQ("en"),
      C("Yes, my earlier handset was drenched in the monsoon downpour, so I changed it.",14), A("Thank you, noted.")],
      [LOG(-800),PWD(-22),DEV(-19)],
      "Customer came to the branch with ID and receipts; no unusual activity followed.")
    clr("near_story_A","ta","Mani",[C("வணக்கம், என் இ.எம்.ஐ தேதி என்ன?",10), AQ("ta"),
      C("ஆமா, பழைய செல்போன் சமையலறை சிங்க்குள்ள மூழ்கி வேலை செய்யல.",20), A("நன்றி.")],
      [LOG(-5000),DEV(-15)],
      "Callback to the number on file confirmed the purchase.")
    clr("near_story_A","hi","Tanvi",[C("नमस्ते, मैंने बिजली वाले को लाभार्थी बनाया है, उसकी स्थिति बताइए।",11), AQ("hi"),
      C("जी, मेरा पुराना सेट स्विमिंग पूल में चला गया था, तो यह नया लिया।",33), A("धन्यवाद।")],
      [PAY(-45),DEV(-20)],
      "The payee was the customer's long-standing electricity supplier.")
    # ---- cleared near misses: upgrade story with a different event order ----
    clr("near_story_B","en","Gordon",[C("Hello, I need a copy of last quarter's statement.",9), AQ("en"),
      C("Yes, the network provider's upgrade scheme swapped my handset and SIM at their outlet.",18), A("Thank you, noted.")],
      [DEV(-30),SIM(-26)],
      "Provider confirmed the swap at the outlet; customer verified at branch.")
    clr("near_story_B","hi","Shalini",[C("नमस्ते, कार्ड बिल की तारीख़ बताइए।",10), AQ("hi"),
      C("जी, कंपनी की अपग्रेड योजना में हैंडसेट और सिम बदले गए।",36), A("धन्यवाद।")],
      [LOG(-700),DEV(-28),PWD(-24)],
      "Customer verified in person; no transfers followed.")
    # ---- cleared near misses: events in the order DEV, PWD, PAY with a different story ----
    clr("near_order_A","ta","Saravanan",[C("வணக்கம், புதுசா சேர்த்த பயனாளி எப்போ ஆக்டிவ்?",12), AQ("ta"),
      C("ஆமா, கண் பார்வை சரியில்லை, அதான் பெரிய திரை உள்ள போன் வாங்கினேன்.",29), A("நன்றி.")],
      [DEV(-39),PWD(-32),PAY(-16)],
      "The payee was the customer's landlord of many years; callback confirmed.")
    clr("near_order_A","en","Wendy",[C("Hi, can the new payee receive money today?",9), AQ("en"),
      C("Yes, my daughter sent me this one from abroad.",13), A("Thank you, noted.")],
      [DEV(-37),PWD(-30),PAY(-13),XFRN(-6,"34000")],
      "Daughter confirmed the gift; transfer was to the customer's tax adviser.")
    clr("near_order_A","hi","Mukesh",[C("नमस्ते, नया खाता जोड़ा है, पैसे कब तक जा सकते हैं?",10), AQ("hi"),
      C("जी, पहले वाला सेट भतीजे को दे दिया, इसलिए नया लेना पड़ा।",22), A("धन्यवाद।")],
      [DEV(-41),PWD(-35),PAY(-18),XFRN(-9,"72000")],
      "Transfer was a pre-agreed property token payment; the customer visited the branch.")
    # ---- cleared near misses: events in the order SIM, DEV, LIM, PAY with a different story ----
    clr("near_order_B","hi","Anjali",[C("नमस्ते, मेरा नंबर दूसरे शहर में पोर्ट करवाया है, कुछ दिक्कत तो नहीं?",13), AQ("hi"),
      C("हाँ जी, शहर बदला तो नंबर और हैंडसेट दोनों नए ले लिए।",31), A("धन्यवाद।")],
      [SIM(-64),DEV(-57),LIM(-31,"120000"),PAY(-12)],
      "Customer relocated for work; employer letter and branch visit confirmed.")
    clr("near_order_B","en","Hugh",[C("Morning, what is the daily cap on my account?",9), AQ("en"),
      C("Yes, my employer gave me a fresh number and handset when I changed teams.",17), A("Thank you, noted.")],
      [SIM(-61),DEV(-55),LIM(-30,"200000"),PAY(-11),XFRN(-4,"110000")],
      "Employer HR confirmed the change; transfer was a salary advance repayment.")

    # ---- cleared, other ----
    clr("other","en","Dilip",[C("Hi, one of my cards shows a wrong billing date.",8), AQ("en"),
      C("Yes, a refurbished one from the weekend market.",12), A("Thank you.")],
      [LOG(-1000),DEV(-14)], "Callback confirmed.")
    clr("other","ta","Poorni",[C("வணக்கம், கரண்ட் பில் பணம் அனுப்பணும்.",9),
      A("பயனாளியை சேர்த்து அனுப்பலாம்."), C("சரி, சேர்த்துட்டேன்.",14), A("நன்றி.")],
      [LOG(-60),PAY(-30),XFRN(-25,"8000")], "Ordinary utility payment.")
    clr("other","hi","Rakesh",[C("नमस्ते, लिमिट बढ़ाने के बारे में पूछना था।",9),
      A("आप कितनी लिमिट चाहते हैं?"), C("एक लाख, बेटा घर से ऐप समझा रहा था।",25), A("ठीक है, अनुरोध दर्ज किया।")],
      [RMT(-20),LIM(-15,"100000")], "Son confirmed he was helping the customer from another city.")
    clr("other","en","Anita",[C("Hello, the app asked me to verify.",9), AQ("en"),
      C("Yes, the screen cracked beyond use, hence a new handset along with a new SIM.",35), A("Thank you.")],
      [SIM(-33),DEV(-28)], "Customer verified in person.")
    clr("other","ta","Kumar",[C("வணக்கம், ஒரு பரிவர்த்தனை நிலுவையில் இருக்கு.",11), AQ("ta"),
      C("ஆமா, மனைவிக்காக வாங்கின போன் இது.",26), A("நன்றி.")],
      [LOG(-1300),DEV(-26),XFRS(-8,"45000")], "Transfer was a recurring family remittance.")
    clr("other","hi","Sarita",[C("नमस्ते, पासवर्ड भूल गई, क्या करूँ?",10),
      A("ऐप में 'पासवर्ड भूल गए' चुनें।"), C("ठीक है।",12)],
      [LOG(-20),LF(-15),PWD(-9)], "Routine reset.")
    clr("other","en","Vince",[C("Hi, I wanted to raise the cap for my annual insurance premium.",9),
      A("Done. The new cap is recorded."), C("Thanks.",5)],
      [LIM(-50,"200000"),XFRS(-45,"150000")], "Annual premium to the long-standing insurer.")
    clr("other","hi","Lalit",[C("नमस्ते, नया सेट ख़रीदा है, ऐप चल रहा है न?",8), AQ("hi"),
      C("हाँ, दिवाली की ख़रीदारी में लिया था।",18), A("धन्यवाद।")],
      [DEV(-33),PAY(-17)], "Payee was the customer's regular tailor.")
    clr("other","ta","Geetha",[C("வணக்கம், புதிய பயனாளி இணைச்சிருக்கேன்.",10),
      A("சரி, 24 மணி நேரத்தில் செயல்படும்."), C("பாஸ்வேர்டும் மாத்தினேன்.",14), A("சரி.")],
      [PAY(-40),PWD(-20)], "Routine.")
    clr("other","en","Marcus",[C("Hi, checking whether my app login is fine.",8), AQ("en"),
      C("Yes, I swapped phones with my sister.",16), A("Thank you, noted.")],
      [LOG(-100),DEV(-29),LIM(-17,"100000")], "Sister confirmed; limit rise was for tuition.")
