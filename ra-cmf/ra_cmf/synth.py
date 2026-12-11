"""
Synthetic, template-based sales conversations for training the RA-CMF prototype.

There is no consented, annotated corpus of real LeadFlow calls yet, so this
module generates labelled conversations in English, Hindi, Marathi and
code-mixed Hindi-English / Marathi-English. Labels are correct *by
construction* (every cue that is labelled was inserted into the text).

The readiness label comes from a documented scoring rule (see
`readiness_from_components`) – it is an assumption of this synthetic dataset,
not a finding about real customers. A model trained on this data is a working
prototype of the architecture; it is NOT validated on real calls.

Text corruption (simulated ASR errors, truncation, missing speaker labels) and
missing metadata produce the per-modality reliability targets.
"""

from __future__ import annotations

import random
from dataclasses import dataclass, field

from .labels import CALL_LANGUAGES, ENGAGEMENT_CUES, INTENTS, LANG_TO_CALL_LANGUAGE, LEAD_STATUSES, OBJECTIONS

# Phrase banks: key -> {en, hi, mr, hir (romanized Hinglish), mrr (romanized Marathi)}
P = {
    # ---------------- agent lines ----------------
    "a_greet": {
        "en": ["Hello, this is {agent} from {company}. Am I speaking with {customer}?", "Good morning {customer}, {agent} here from {company}.", "Hi {customer}, I am calling from {company} about your enquiry."],
        "hi": ["नमस्ते {customer} जी, मैं {company} से {agent} बोल रही हूँ।", "हेलो {customer} जी, मैं {company} से {agent} बात कर रहा हूँ।", "नमस्ते, क्या मेरी बात {customer} जी से हो रही है? मैं {company} से हूँ।"],
        "mr": ["नमस्कार {customer}, मी {company} मधून {agent} बोलतेय.", "हॅलो {customer}, मी {company} कडून {agent} बोलतोय.", "नमस्कार, {customer} बोलताय का? मी {company} मधून फोन केलाय."],
        "hir": ["Namaste {customer} ji, main {company} se {agent} bol rahi hoon.", "Hello {customer} ji, {company} se {agent} baat kar raha hoon."],
        "mrr": ["Namaskar {customer}, mi {company} madhun {agent} boltey.", "Hello {customer}, {company} kadun {agent} boltoy."],
    },
    "c_greet": {
        "en": ["Yes, speaking.", "Yes, tell me.", "Hello, yes."],
        "hi": ["हाँ जी, बोलिए।", "हाँ, बताइए।", "जी, मैं ही बोल रहा हूँ।"],
        "mr": ["हो, बोला.", "हो, मीच बोलतोय.", "हां, सांगा."],
        "hir": ["Haan ji, boliye.", "Haan, bataiye."],
        "mrr": ["Ho, bola.", "Haan, sanga."],
    },
    "a_pitch": {
        "en": ["Our CRM keeps every call, lead and follow-up in one place.", "We help sales teams track leads and never miss a follow-up.", "You had enquired about our {product}, so I wanted to explain it briefly."],
        "hi": ["हमारा CRM हर call, lead और follow-up एक जगह रखता है।", "हम sales team को leads track करने में मदद करते हैं, कोई follow-up miss नहीं होता।", "आपने हमारे {product} के बारे में पूछा था, तो मैं थोड़ा समझा देती हूँ।"],
        "mr": ["आमचं CRM प्रत्येक call, lead आणि follow-up एकाच ठिकाणी ठेवतं.", "आम्ही sales team ला leads track करायला मदत करतो.", "तुम्ही आमच्या {product} बद्दल विचारलं होतं, म्हणून थोडक्यात सांगते."],
        "hir": ["Hamara CRM har call, lead aur follow-up ek jagah rakhta hai.", "Aapne {product} ke baare mein poocha tha, toh main thoda samjha deti hoon."],
        "mrr": ["Amcha CRM pratyek call, lead ani follow-up ekach thikani thevta.", "Tumhi {product} baddal vicharla hota, mhanun thodkyat sangte."],
    },
    "a_answer": {
        "en": ["Yes, it works on mobile and the data syncs automatically.", "It integrates with WhatsApp and email.", "Setup takes about two days and we train your team."],
        "hi": ["हाँ, यह mobile पर भी चलता है और data अपने आप sync होता है।", "यह WhatsApp और email के साथ integrate हो जाता है।", "Setup में लगभग दो दिन लगते हैं और हम आपकी team को training देते हैं।"],
        "mr": ["हो, हे mobile वर पण चालतं आणि data आपोआप sync होतो.", "हे WhatsApp आणि email सोबत integrate होतं.", "Setup ला साधारण दोन दिवस लागतात आणि आम्ही team ला training देतो."],
        "hir": ["Haan, ye mobile par bhi chalta hai aur data sync hota hai.", "Ye WhatsApp aur email ke saath integrate ho jata hai."],
        "mrr": ["Ho, he mobile var pan chalta ani data sync hoto.", "He WhatsApp ani email sobat integrate hota."],
    },
    "a_handle": {
        "en": ["I understand. We have a starter plan and a discount for annual billing.", "Many teams like yours switched to us; I can share references.", "We can start with a free trial so you can check it yourself."],
        "hi": ["मैं समझती हूँ। हमारे पास starter plan है और annual billing पर discount भी है।", "आपकी जैसी कई teams ने हमें चुना है, मैं references भेज सकती हूँ।", "हम free trial से शुरू कर सकते हैं, आप खुद check कर लीजिए।"],
        "mr": ["मी समजू शकते. आमच्याकडे starter plan आहे आणि annual billing वर discount पण आहे.", "तुमच्यासारख्या बऱ्याच teams नी आम्हाला निवडलंय, मी references पाठवू शकते.", "आपण free trial ने सुरुवात करू शकतो."],
        "hir": ["Main samajhti hoon. Starter plan hai aur annual billing par discount bhi hai.", "Hum free trial se shuru kar sakte hain."],
        "mrr": ["Mi samju shakte. Starter plan ahe ani annual billing var discount pan ahe.", "Apan free trial ne suruvat karu shakto."],
    },
    "a_next": {
        "en": ["Shall I schedule a demo for your team this week?", "Can I send you the proposal on WhatsApp?", "When would be a good time to talk again?"],
        "hi": ["क्या मैं इस हफ़्ते आपकी team के लिए demo रख दूँ?", "मैं proposal WhatsApp पर भेज दूँ?", "दोबारा बात करने का सही समय कब रहेगा?"],
        "mr": ["या आठवड्यात तुमच्या team साठी demo ठेवू का?", "मी proposal WhatsApp वर पाठवू का?", "परत कधी बोलायचं?"],
        "hir": ["Kya main is hafte demo rakh doon?", "Proposal WhatsApp par bhej doon?"],
        "mrr": ["Ya athavdyat demo thevu ka?", "Proposal WhatsApp var pathvu ka?"],
    },
    "a_close": {
        "en": ["Thank you for your time, have a good day.", "Thanks, I will follow up as discussed."],
        "hi": ["आपके समय के लिए धन्यवाद।", "धन्यवाद, जैसा तय हुआ वैसे मैं follow-up करूँगी।"],
        "mr": ["वेळ दिल्याबद्दल धन्यवाद.", "धन्यवाद, ठरल्याप्रमाणे मी follow-up करेन."],
        "hir": ["Aapke time ke liye dhanyavaad.", "Thank you, main follow-up karungi."],
        "mrr": ["Vel dilyabaddal dhanyavaad.", "Thank you, mi follow-up karen."],
    },
    # ---------------- customer intent ----------------
    "i_Product Inquiry": {
        "en": ["What exactly does your software do?", "I wanted to understand the features first.", "How is this different from a normal spreadsheet?"],
        "hi": ["आपका software असल में क्या-क्या करता है?", "मुझे पहले features समझने थे।", "यह normal Excel sheet से अलग कैसे है?"],
        "mr": ["तुमचं software नक्की काय काय करतं?", "मला आधी features समजून घ्यायचे होते.", "हे साध्या Excel sheet पेक्षा वेगळं कसं आहे?"],
        "hir": ["Aapka software kya kya karta hai?", "Mujhe pehle features samajhne the."],
        "mrr": ["Tumcha software nakki kay kay karta?", "Mala adhi features samjun ghyayche hote."],
    },
    "i_Interested": {
        "en": ["This sounds useful for our team.", "Okay, I like the idea, it could help us.", "That is exactly the problem we have right now."],
        "hi": ["यह हमारी team के काम का लगता है।", "अच्छा है, यह हमारे लिए useful हो सकता है।", "हमें अभी बिल्कुल यही problem है।"],
        "mr": ["हे आमच्या team च्या कामाचं वाटतंय.", "छान आहे, हे आम्हाला उपयोगी पडू शकतं.", "आम्हाला आत्ता नेमका हाच प्रॉब्लेम आहे."],
        "hir": ["Ye hamari team ke kaam ka lagta hai.", "Achha hai, ye useful ho sakta hai."],
        "mrr": ["He amchya team chya kamacha vatatay.", "Chhan ahe, he upyogi padu shakta."],
    },
    "i_Price Comparison": {
        "en": ["Another vendor quoted us a lower price.", "How does your pricing compare with Zoho?", "We are comparing three options on price."],
        "hi": ["दूसरी company हमें इससे कम price दे रही है।", "आपकी pricing Zoho से कैसे compare होती है?", "हम price पर तीन options compare कर रहे हैं।"],
        "mr": ["दुसरी company आम्हाला यापेक्षा कमी price देतेय.", "तुमची pricing Zoho पेक्षा कशी आहे?", "आम्ही price वर तीन options compare करतोय."],
        "hir": ["Doosri company kam price de rahi hai.", "Aapki pricing Zoho se kaise compare hoti hai?"],
        "mrr": ["Dusri company kami price detey.", "Tumchi pricing Zoho peksha kashi ahe?"],
    },
    "i_Purchase Consideration": {
        "en": ["If the price works, we can start next month.", "We are planning to buy a CRM this quarter.", "Send me the final quote, I will take it to purchase."],
        "hi": ["अगर price ठीक रहा तो हम अगले महीने से शुरू कर सकते हैं।", "हम इसी quarter में CRM लेने का plan कर रहे हैं।", "Final quote भेज दीजिए, मैं purchase में डाल देता हूँ।"],
        "mr": ["Price बरोबर असेल तर आपण पुढच्या महिन्यापासून सुरू करू.", "आम्ही याच quarter मध्ये CRM घ्यायचा विचार करतोय.", "Final quote पाठवा, मी purchase कडे देतो."],
        "hir": ["Agar price theek raha toh agle mahine se shuru kar sakte hain.", "Hum isi quarter CRM lene ka plan kar rahe hain."],
        "mrr": ["Price barobar asel tar pudhchya mahinyapasun suru karu.", "Amhi yach quarter madhe CRM ghyaycha vichar kartoy."],
    },
    "i_Not Interested": {
        "en": ["We are not looking for this right now.", "Sorry, we already have a system and are happy with it.", "Please do not call again, we are not interested."],
        "hi": ["अभी हमें इसकी ज़रूरत नहीं है।", "माफ़ कीजिए, हमारे पास पहले से system है और हम खुश हैं।", "दोबारा call मत कीजिए, हमें interest नहीं है।"],
        "mr": ["आत्ता आम्हाला याची गरज नाही.", "माफ करा, आमच्याकडे आधीच system आहे.", "परत call करू नका, आम्हाला interest नाही."],
        "hir": ["Abhi hamein iski zaroorat nahi hai.", "Hamein interest nahi hai, dobara call mat kijiye."],
        "mrr": ["Atta amhala yachi garaj nahi.", "Amhala interest nahi, parat call karu naka."],
    },
    "i_Requires More Information": {
        "en": ["Can you send me more details first?", "I need to read about it before deciding.", "Please email the brochure and case studies."],
        "hi": ["पहले मुझे पूरी details भेज दीजिए।", "Decide करने से पहले मुझे इसके बारे में पढ़ना होगा।", "Brochure और case studies email कर दीजिए।"],
        "mr": ["आधी मला पूर्ण details पाठवा.", "ठरवण्याआधी मला याबद्दल वाचावं लागेल.", "Brochure आणि case studies email करा."],
        "hir": ["Pehle mujhe poori details bhej dijiye.", "Brochure email kar dijiye."],
        "mrr": ["Adhi mala purna details pathva.", "Brochure email kara."],
    },
    "i_Unclear": {
        "en": ["Hmm, okay.", "I am not sure, let us see.", "Okay okay."],
        "hi": ["हम्म, ठीक है।", "पता नहीं, देखते हैं।", "अच्छा अच्छा।"],
        "mr": ["हम्म, ठीक आहे.", "माहित नाही, बघू.", "बरं बरं."],
        "hir": ["Hmm, theek hai.", "Pata nahi, dekhte hain."],
        "mrr": ["Hmm, theek ahe.", "Mahit nahi, baghu."],
    },
    # ---------------- requirements ----------------
    "r_budget": {
        "en": ["Our budget is around two lakh for this year.", "We can spend about fifteen thousand a month."],
        "hi": ["हमारा budget इस साल के लिए करीब दो लाख है।", "हम महीने का लगभग पंद्रह हज़ार खर्च कर सकते हैं।"],
        "mr": ["आमचं budget या वर्षासाठी साधारण दोन लाख आहे.", "आम्ही महिन्याला साधारण पंधरा हजार खर्च करू शकतो."],
        "hir": ["Hamara budget kareeb do lakh hai.", "Mahine ka pandrah hazaar tak kharch kar sakte hain."],
        "mrr": ["Amcha budget sadharan don lakh ahe.", "Mahinyala pandhra hazar paryant kharch karu shakto."],
    },
    "r_quantity": {
        "en": ["We need it for about twenty users.", "Our sales team has fifty people."],
        "hi": ["हमें करीब बीस users के लिए चाहिए।", "हमारी sales team में पचास लोग हैं।"],
        "mr": ["आम्हाला साधारण वीस users साठी हवं आहे.", "आमच्या sales team मध्ये पन्नास लोक आहेत."],
        "hir": ["Hamein bees users ke liye chahiye.", "Hamari team mein pachaas log hain."],
        "mrr": ["Amhala vees users sathi hava ahe.", "Amchya team madhe pannas lok ahet."],
    },
    "r_timeline": {
        "en": ["We want to go live before the end of this month.", "We need it within the next two weeks."],
        "hi": ["हम इस महीने के आख़िर तक live होना चाहते हैं।", "हमें अगले दो हफ़्तों में चाहिए।"],
        "mr": ["आम्हाला या महिन्याच्या शेवटपर्यंत live व्हायचं आहे.", "आम्हाला पुढच्या दोन आठवड्यांत हवं आहे."],
        "hir": ["Is mahine ke end tak live hona hai.", "Agle do hafton mein chahiye."],
        "mrr": ["Ya mahinyachya shevti paryant live vhaycha ahe.", "Pudhchya don athavdyat hava ahe."],
    },
    "r_feature": {
        "en": ["We need daily visit reports for field staff.", "WhatsApp integration is a must for us."],
        "hi": ["हमें field staff के लिए daily visit report चाहिए।", "हमारे लिए WhatsApp integration ज़रूरी है।"],
        "mr": ["आम्हाला field staff साठी daily visit report हवा.", "आमच्यासाठी WhatsApp integration गरजेचं आहे."],
        "hir": ["Field staff ke liye daily report chahiye.", "WhatsApp integration zaroori hai."],
        "mrr": ["Field staff sathi daily report hava.", "WhatsApp integration garjecha ahe."],
    },
    # ---------------- objections ----------------
    "o_price": {
        "en": ["Honestly the price feels too high.", "That is more expensive than we expected."],
        "hi": ["सच कहूँ तो price थोड़ा ज़्यादा लग रहा है।", "यह हमारी सोच से महँगा है।"],
        "mr": ["खरं सांगायचं तर price जरा जास्त वाटतेय.", "हे आमच्या अपेक्षेपेक्षा महाग आहे."],
        "hir": ["Sach kahoon toh price zyada lag raha hai.", "Ye kaafi mehenga hai."],
        "mrr": ["Khara sangaycha tar price jara jast vatatey.", "He khup mahag ahe."],
    },
    "o_budget": {
        "en": ["We do not have budget for this right now.", "This year's budget is already used up."],
        "hi": ["अभी हमारे पास इसके लिए budget नहीं है।", "इस साल का budget पहले ही खत्म हो गया है।"],
        "mr": ["आत्ता आमच्याकडे यासाठी budget नाही.", "या वर्षीचं budget आधीच संपलंय."],
        "hir": ["Abhi iske liye budget nahi hai.", "Is saal ka budget khatam ho gaya."],
        "mrr": ["Atta yasathi budget nahi.", "Ya varshicha budget sampla."],
    },
    "o_trust": {
        "en": ["I have not heard of your company before.", "How do I know our data will be safe with you?"],
        "hi": ["मैंने आपकी company का नाम पहले नहीं सुना।", "हमारा data आपके पास safe रहेगा, यह कैसे पता?"],
        "mr": ["मी तुमच्या company चं नाव आधी ऐकलं नाही.", "आमचा data तुमच्याकडे safe राहील हे कसं कळणार?"],
        "hir": ["Aapki company ka naam pehle nahi suna.", "Data safe rahega ye kaise pata?"],
        "mrr": ["Tumchya company cha nav adhi aikla nahi.", "Data safe rahil he kasa kalnar?"],
    },
    "o_feature": {
        "en": ["It does not have the Tally integration we need.", "We need offline mode, which you do not have."],
        "hi": ["इसमें हमें जो Tally integration चाहिए वो नहीं है।", "हमें offline mode चाहिए, वो आपके पास नहीं है।"],
        "mr": ["यात आम्हाला हवं असलेलं Tally integration नाही.", "आम्हाला offline mode हवा, तो तुमच्याकडे नाही."],
        "hir": ["Isme Tally integration nahi hai.", "Offline mode chahiye, wo nahi hai."],
        "mrr": ["Yat Tally integration nahi.", "Offline mode hava, to nahi."],
    },
    "o_timing": {
        "en": ["Call me after Diwali, this is a busy season.", "Not now, maybe next quarter."],
        "hi": ["दिवाली के बाद call कीजिए, अभी busy season है।", "अभी नहीं, शायद अगले quarter में।"],
        "mr": ["दिवाळीनंतर call करा, आत्ता busy season आहे.", "आत्ता नाही, कदाचित पुढच्या quarter मध्ये."],
        "hir": ["Diwali ke baad call kijiye.", "Abhi nahi, shayad agle quarter."],
        "mrr": ["Diwali nantar call kara.", "Atta nahi, kadachit pudhchya quarter."],
    },
    "o_competitor": {
        "en": ["We are already talking to Salesforce.", "Zoho gave us a better offer."],
        "hi": ["हम पहले से Salesforce से बात कर रहे हैं।", "Zoho ने हमें बेहतर offer दिया है।"],
        "mr": ["आम्ही आधीच Salesforce शी बोलतोय.", "Zoho ने आम्हाला चांगली offer दिलीय."],
        "hir": ["Hum Salesforce se baat kar rahe hain.", "Zoho ne better offer diya hai."],
        "mrr": ["Amhi Salesforce shi boltoy.", "Zoho ne changli offer diliye."],
    },
    "o_authority": {
        "en": ["I will have to check with my director first.", "The final decision is with our owner."],
        "hi": ["मुझे पहले अपने director से पूछना पड़ेगा।", "Final decision हमारे owner का है।"],
        "mr": ["मला आधी आमच्या director ला विचारावं लागेल.", "Final decision आमच्या owner चा आहे."],
        "hir": ["Pehle director se poochna padega.", "Final decision owner ka hai."],
        "mrr": ["Adhi director la vicharava lagel.", "Final decision owner cha ahe."],
    },
    "o_other": {
        "en": ["Our team is not very comfortable with new software.", "We had a bad experience with a CRM before."],
        "hi": ["हमारी team नए software के साथ comfortable नहीं है।", "पहले CRM के साथ हमारा experience अच्छा नहीं रहा।"],
        "mr": ["आमची team नवीन software सोबत comfortable नाही.", "आधी CRM चा अनुभव चांगला नव्हता."],
        "hir": ["Team naye software ke saath comfortable nahi hai.", "Pehle ka experience achha nahi tha."],
        "mrr": ["Team navin software sobat comfortable nahi.", "Adhicha anubhav changla navhta."],
    },
    "o_resolved": {
        "en": ["Okay, that makes sense.", "Fine, that solves my concern."],
        "hi": ["ठीक है, यह बात समझ में आती है।", "चलो, इससे मेरी चिंता दूर हो गई।"],
        "mr": ["ठीक आहे, हे पटतंय.", "बरं, यामुळे माझी शंका दूर झाली."],
        "hir": ["Theek hai, samajh aa gaya.", "Chalo, concern clear ho gaya."],
        "mrr": ["Theek ahe, patatay.", "Bara, shanka dur jhali."],
    },
    # ---------------- engagement cues ----------------
    "e_asked_questions": {
        "en": ["Does it work on mobile?", "How long does the setup take?", "Can it send reminders automatically?"],
        "hi": ["क्या यह mobile पर चलेगा?", "Setup में कितना time लगेगा?", "क्या यह reminders अपने आप भेजता है?"],
        "mr": ["हे mobile वर चालेल का?", "Setup ला किती वेळ लागेल?", "हे reminders आपोआप पाठवतं का?"],
        "hir": ["Kya ye mobile par chalega?", "Setup mein kitna time lagega?"],
        "mrr": ["He mobile var chalel ka?", "Setup la kiti vel lagel?"],
    },
    "e_requested_demo": {
        "en": ["Can you show us a demo?", "I would like my team to see a live demo."],
        "hi": ["क्या आप हमें demo दिखा सकते हैं?", "मैं चाहता हूँ मेरी team live demo देखे।"],
        "mr": ["तुम्ही आम्हाला demo दाखवू शकता का?", "माझ्या team ने live demo बघावा असं वाटतं."],
        "hir": ["Demo dikha sakte hain?", "Team ko live demo dikhana hai."],
        "mrr": ["Demo dakhvu shakta ka?", "Team la live demo dakhvaycha ahe."],
    },
    "e_requested_pricing": {
        "en": ["What is the price per user?", "Please send me the pricing details."],
        "hi": ["Per user price कितना है?", "Pricing details भेज दीजिए।"],
        "mr": ["Per user price किती आहे?", "Pricing details पाठवा."],
        "hir": ["Per user price kitna hai?", "Pricing details bhej dijiye."],
        "mrr": ["Per user price kiti ahe?", "Pricing details pathva."],
    },
    "e_committed_next_step": {
        "en": ["Yes, let us do the demo on Thursday.", "Okay, send it, I will review it by Friday."],
        "hi": ["हाँ, गुरुवार को demo रख लेते हैं।", "ठीक है, भेज दीजिए, मैं शुक्रवार तक देख लूँगा।"],
        "mr": ["हो, गुरुवारी demo ठेवूया.", "ठीक आहे, पाठवा, मी शुक्रवारपर्यंत बघतो."],
        "hir": ["Haan, Thursday ko demo rakh lete hain.", "Theek hai, bhej dijiye, Friday tak dekh loonga."],
        "mrr": ["Ho, Thursday la demo thevuya.", "Theek ahe, pathva, Friday paryant baghto."],
    },
    "e_hesitation": {
        "en": ["I am not sure, I need to think about it.", "Let me see, I cannot say anything now."],
        "hi": ["पक्का नहीं कह सकता, सोचना पड़ेगा।", "देखते हैं, अभी कुछ नहीं कह सकता।"],
        "mr": ["नक्की सांगू शकत नाही, विचार करावा लागेल.", "बघू, आत्ता काही सांगू शकत नाही."],
        "hir": ["Pakka nahi keh sakta, sochna padega.", "Dekhte hain, abhi kuch nahi keh sakta."],
        "mrr": ["Nakki sangu shakat nahi, vichar karava lagel.", "Baghu, atta kahi sangu shakat nahi."],
    },
    "e_disengaged": {
        "en": ["I am busy, I have to go.", "Okay fine, bye."],
        "hi": ["मैं busy हूँ, मुझे जाना है।", "ठीक है, bye।"],
        "mr": ["मी busy आहे, मला जायचंय.", "ठीक आहे, bye."],
        "hir": ["Main busy hoon, jana hai.", "Theek hai, bye."],
        "mrr": ["Mi busy ahe, mala jaycha.", "Theek ahe, bye."],
    },
}

AGENTS = ["Asha", "Neha", "Rahul", "Priya", "Amit", "Sneha"]
CUSTOMERS = ["Sharma", "Rakesh", "Patil", "Deshmukh", "Mehta", "Kulkarni", "Joshi", "Iyer"]
COMPANIES = ["LeadFlow", "BrightDesk", "SalesPro"]
PRODUCTS = ["CRM", "sales software", "lead manager"]

# Which phrase-bank language each conversation language draws its lines from.
LANG_MIX = {
    "en": [("en", 1.0)],
    "hi": [("hi", 1.0)],
    "mr": [("mr", 1.0)],
    "hi-en": [("hi", 0.55), ("hir", 0.3), ("en", 0.15)],
    "mr-en": [("mr", 0.55), ("mrr", 0.3), ("en", 0.15)],
}
LANG_WEIGHTS = {"en": 0.2, "hi": 0.2, "mr": 0.15, "hi-en": 0.3, "mr-en": 0.15}

# Probability of each cue / objection / requirement given the intent (dataset assumptions).
CUE_P = {
    "Product Inquiry": {"asked_questions": 0.9, "requested_demo": 0.4, "requested_pricing": 0.3, "committed_next_step": 0.25, "hesitation": 0.2, "disengaged": 0.05},
    "Interested": {"asked_questions": 0.7, "requested_demo": 0.6, "requested_pricing": 0.4, "committed_next_step": 0.55, "hesitation": 0.1, "disengaged": 0.02},
    "Price Comparison": {"asked_questions": 0.4, "requested_demo": 0.2, "requested_pricing": 0.7, "committed_next_step": 0.25, "hesitation": 0.4, "disengaged": 0.05},
    "Purchase Consideration": {"asked_questions": 0.5, "requested_demo": 0.5, "requested_pricing": 0.7, "committed_next_step": 0.75, "hesitation": 0.1, "disengaged": 0.02},
    "Not Interested": {"asked_questions": 0.05, "requested_demo": 0.02, "requested_pricing": 0.05, "committed_next_step": 0.02, "hesitation": 0.3, "disengaged": 0.8},
    "Requires More Information": {"asked_questions": 0.6, "requested_demo": 0.2, "requested_pricing": 0.4, "committed_next_step": 0.3, "hesitation": 0.45, "disengaged": 0.05},
    "Unclear": {"asked_questions": 0.1, "requested_demo": 0.05, "requested_pricing": 0.05, "committed_next_step": 0.05, "hesitation": 0.5, "disengaged": 0.25},
}
OBJ_P = {
    "Product Inquiry": 0.25, "Interested": 0.3, "Price Comparison": 0.85, "Purchase Consideration": 0.4,
    "Not Interested": 0.6, "Requires More Information": 0.35, "Unclear": 0.15,
}
OBJ_TYPE_W = {
    "Price Comparison": {"price": 4, "competitor": 4, "budget": 1, "trust": 1, "feature": 1, "timing": 0.5, "authority": 0.5, "other": 0.5},
    None: {"price": 2, "budget": 1.5, "trust": 1, "feature": 1, "timing": 1.5, "competitor": 1, "authority": 1.2, "other": 0.6},
}
REQ_P = {
    "Purchase Consideration": 0.7, "Interested": 0.5, "Product Inquiry": 0.35, "Price Comparison": 0.4,
    "Requires More Information": 0.3, "Not Interested": 0.05, "Unclear": 0.05,
}
INTENT_BASE = {
    "Purchase Consideration": 0.72, "Interested": 0.58, "Price Comparison": 0.45, "Product Inquiry": 0.42,
    "Requires More Information": 0.36, "Not Interested": 0.08, "Unclear": 0.28,
}
STATUS_EFFECT = {"NEW": 0.0, "CONTACTED": 0.0, "INTERESTED": 0.04, "QUALIFIED": 0.07, "FOLLOW_UP_REQUIRED": 0.02, "CONVERTED": 0.05, "LOST": -0.1}
STATUS_BY_INTENT = {
    "Purchase Consideration": ["INTERESTED", "QUALIFIED", "FOLLOW_UP_REQUIRED", "CONTACTED"],
    "Interested": ["CONTACTED", "INTERESTED", "QUALIFIED", "NEW"],
    "Not Interested": ["CONTACTED", "LOST", "NEW"],
}


@dataclass
class Sample:
    text: str
    lang: str
    intent: int
    objections: list[float]
    cues: list[float]
    readiness: int
    readiness_score: float
    context: dict
    reliability_target: dict = field(default_factory=dict)
    asr_confidence: float | None = None
    code_mixed: bool = False
    truncated: bool = False


def _line(rng: random.Random, key: str, lang: str, fill: dict) -> str:
    bank_langs, weights = zip(*LANG_MIX[lang])
    bank = rng.choices(bank_langs, weights=weights)[0]
    return rng.choice(P[key][bank]).format(**fill)


def readiness_from_components(rng, intent, cues, objections, resolved, reqs, status, prev_calls, customer_turns):
    """Dataset assumption: a transparent scoring rule turned into a label with noise."""
    s = INTENT_BASE[intent]
    s += 0.1 * cues["committed_next_step"] + 0.07 * cues["requested_demo"] + 0.05 * cues["requested_pricing"] + 0.03 * cues["asked_questions"]
    s -= 0.15 * cues["disengaged"] + 0.07 * cues["hesitation"]
    s += 0.06 * ("r_budget" in reqs) + 0.06 * ("r_timeline" in reqs) + 0.03 * ("r_quantity" in reqs)
    for obj in objections:
        s -= 0.03 if obj in resolved else 0.1
    s += STATUS_EFFECT[status] + 0.02 * min(prev_calls, 3)
    s = min(1.0, max(0.0, s + rng.gauss(0, 0.05)))
    if customer_turns < 2 or (intent == "Unclear" and rng.random() < 0.6):
        return 3, s  # Insufficient Information
    return (0 if s >= 0.62 else 1 if s >= 0.4 else 2), s


def _corrupt(rng: random.Random, turns: list[str], corruption=None, truncate_p=0.15):
    """Simulated ASR errors / truncation / missing speaker labels. Returns (text, text_reliability, truncated, level)."""
    if corruption is None:
        level = 0.0 if rng.random() < 0.45 else rng.uniform(0.05, 0.6)
    else:
        level = rng.uniform(*corruption)
    out = []
    for turn in turns:
        words = turn.split(" ")
        new = []
        for w in words:
            r = rng.random()
            if r < level * 0.35:
                continue  # dropped word
            if r < level * 0.5 and len(w) > 3:
                i = rng.randrange(len(w) - 1)
                w = w[:i] + w[i + 1 :]  # mangled word
            new.append(w)
            if rng.random() < level * 0.05:
                new.append("[inaudible]")
        out.append(" ".join(new))
    truncated = rng.random() < truncate_p
    if truncated:
        keep = max(2, int(len(out) * rng.uniform(0.3, 0.7)))
        out = out[:keep]
    no_speakers = rng.random() < 0.1
    if no_speakers:
        out = [t.split(": ", 1)[-1] for t in out]
    reliability = (1 - level) * (0.6 if truncated else 1.0) * (0.85 if no_speakers else 1.0)
    return "\n".join(out), reliability, truncated, level


def generate(n: int, seed: int = 0, corruption=None, truncate_p=0.15, langs_only=None) -> list[Sample]:
    """n conversations. corruption=(lo, hi) forces the ASR-error level; langs_only restricts languages."""
    rng = random.Random(seed)
    weights = {k: v for k, v in LANG_WEIGHTS.items() if not langs_only or k in langs_only}
    langs, lw = zip(*weights.items())
    samples = []
    for _ in range(n):
        lang = rng.choices(langs, weights=lw)[0]
        intent = rng.choice(INTENTS)
        fill = {"agent": rng.choice(AGENTS), "customer": rng.choice(CUSTOMERS), "company": rng.choice(COMPANIES), "product": rng.choice(PRODUCTS)}
        cues = {c: int(rng.random() < CUE_P[intent][c]) for c in ENGAGEMENT_CUES}
        objections = []
        if rng.random() < OBJ_P[intent]:
            weights = OBJ_TYPE_W.get(intent, OBJ_TYPE_W[None])
            k = 1 if rng.random() < 0.7 else 2
            while len(objections) < k:
                o = rng.choices(list(weights), weights=list(weights.values()))[0]
                if o not in objections:
                    objections.append(o)
        resolved = {o for o in objections if rng.random() < 0.4}
        reqs = [r for r in ("r_budget", "r_quantity", "r_timeline", "r_feature") if rng.random() < REQ_P[intent]]

        status = rng.choice(STATUS_BY_INTENT.get(intent, LEAD_STATUSES))
        prev_calls = rng.choice([0, 0, 0, 1, 1, 2, 3, 5])

        # --- assemble the conversation ---
        A = lambda key: f"Agent: {_line(rng, key, lang, fill)}"  # noqa: E731
        C = lambda key: f"Customer: {_line(rng, key, lang, fill)}"  # noqa: E731
        turns = [A("a_greet"), C("c_greet"), A("a_pitch")]
        short = intent == "Unclear" and rng.random() < 0.5
        turns.append(C(f"i_{intent}"))
        middle = []
        if cues["asked_questions"]:
            middle += [C("e_asked_questions"), A("a_answer")]
        for r in reqs:
            middle.append(C(r))
        for o in objections:
            block = [C(f"o_{o}"), A("a_handle")]
            if o in resolved:
                block.append(C("o_resolved"))
            middle.append(block)
        if cues["requested_pricing"]:
            middle.append(C("e_requested_pricing"))
        if cues["requested_demo"]:
            middle.append(C("e_requested_demo"))
        rng.shuffle(middle)
        for m in middle:
            turns.extend(m if isinstance(m, list) else [m])
        if not short:
            turns.append(A("a_next"))
            for cue in ("committed_next_step", "hesitation", "disengaged"):
                if cues[cue]:
                    turns.append(C(f"e_{cue}"))
            turns.append(A("a_close"))
        if short:
            cues = {c: 0 for c in cues} | {"hesitation": cues["hesitation"]}
            if cues["hesitation"]:
                turns.append(C("e_hesitation"))
        customer_turns = sum(t.startswith("Customer:") for t in turns)

        r_idx, r_score = readiness_from_components(rng, intent, cues, objections, resolved, reqs, status, prev_calls, customer_turns)
        text, text_rel, truncated, level = _corrupt(rng, turns, corruption, truncate_p)

        # --- context with randomly missing metadata ---
        words = len(text.split())
        context = {
            "lead_status": status if rng.random() > 0.1 else None,
            "previous_calls": prev_calls if rng.random() > 0.15 else None,
            "call_duration_seconds": int(words * rng.uniform(0.35, 0.6) + rng.uniform(5, 40)) if rng.random() > 0.2 else None,
            "call_language": LANG_TO_CALL_LANGUAGE[lang] if rng.random() > 0.15 else rng.choice(CALL_LANGUAGES),
        }
        present = sum(v is not None for v in context.values()) / 4
        context_rel = present * (1.0 if context["call_language"] == LANG_TO_CALL_LANGUAGE[lang] else 0.7)
        lid_rel = (1.0 if lang in ("en", "hi", "mr") else 0.8) * (1 - 0.6 * level)

        asr_conf = None
        if rng.random() < 0.5:
            asr_conf = min(1.0, max(0.0, 1 - level + rng.gauss(0, 0.07)))

        samples.append(
            Sample(
                text=text,
                lang=lang,
                intent=INTENTS.index(intent),
                objections=[float(o in objections) for o in OBJECTIONS],
                cues=[float(cues[c]) for c in ENGAGEMENT_CUES],
                readiness=r_idx,
                readiness_score=r_score,
                context=context,
                reliability_target={"text": text_rel, "context": context_rel, "language_id": lid_rel},
                asr_confidence=asr_conf,
                code_mixed=lang in ("hi-en", "mr-en"),
                truncated=truncated,
            )
        )
    return samples
