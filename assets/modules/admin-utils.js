(function(){
"use strict";
function detectParsha(fileName){
  const base=String(fileName||"").replace(/\.pdf$/i,"").replace(/[_]+/g," ").replace(/\s+/g," ").trim();
  const after=base.match(/פרשת\s+(.+?)(?=\s+(?:עלון|שבועי|תשפ|20\d{2})|$)/u);
  let candidate=(after?after[1]:base.replace(/^(?:עלון(?:\s+שבועי)?|שבועי)\s*[-–—:]?\s*/u,"").replace(/^פרשת\s*/u,"")).trim();
  candidate=candidate.replace(/\s+(?:תשפ[א-ת״׳"]*|20\d{2}).*$/u,"").replace(/\s*[-–—]\s*(?:עלון|שבועי).*$/u,"").trim();
  const names=["וזאת הברכה","חיי שרה","לך לך","אחרי מות","בהר בחוקותי","מטות מסעי","כי תבוא","כי תשא","כי תצא","בהעלותך","נשא","וירא","תולדות","ויצא","וישלח","וישב","מקץ","ויגש","ויחי","שמות","וארא","בשלח","יתרו","משפטים","תרומה","תצוה","ויקהל","פקודי","ויקרא","צו","שמיני","תזריע","מצורע","קדושים","אמור","בהר","בחוקותי","במדבר","שלח","קרח","חוקת","בלק","פינחס","מטות","מסעי","דברים","ואתחנן","עקב","ראה","שופטים","נצבים","וילך","האזינו","בראשית","נח","בא"];
  const norm=s=>s.replace(/[-–—]/g," ").replace(/\s+/g," ").trim();
  const found=names.sort((a,b)=>b.length-a.length).find(name=>norm(candidate).startsWith(norm(name)));
  return found||candidate;
}

function canvasBlob(canvas,quality){return new Promise((resolve,reject)=>canvas.toBlob(blob=>blob?resolve(blob):reject(new Error("לא ניתן להמיר עמוד לתמונה")),"image/jpeg",quality))}

function parseLotteryInput(raw){
 const text=String(raw||"").trim();
 if(!text)throw new Error("יש להזין מספרים להגרלה.");
 const values=new Set();
 const parts=text.split(",");
 if(parts.some(part=>!part.trim()))throw new Error("יש לבדוק שאין פסיקים ריקים.");
 for(const part of parts){
  const token=part.trim();
  const range=token.match(/^(\d{1,4})\s*-\s*(\d{1,4})$/);
  if(range){
   const start=Number(range[1]),end=Number(range[2]);
   if(start>end)throw new Error("טווח מספרים חייב להיות בסדר עולה.");
   if(end-start>9999)throw new Error("טווח המספרים גדול מדי.");
   for(let n=start;n<=end;n++)values.add(n);
  }else if(/^\d{1,4}$/.test(token)){values.add(Number(token))}
  else throw new Error("פורמט לא תקין. השתמש במספרים, פסיקים וטווחים עם מקף בלבד.");
  if(values.size>10000)throw new Error("אפשר להזין עד 10,000 מספרים שונים.");
 }
 if(values.size<5)throw new Error("נדרשים לפחות חמישה מספרים שונים להגרלה.");
 return Array.from(values);
}

function parshaFromTitle(title){
 const value=String(title||"").trim();
 const match=value.match(/פרשת\s+(.+?)(?:\s*[–—-]\s*|$)/u);
 return (match?match[1]:value.replace(/^עלון שבועי\s*[–—-]?\s*/u,"").replace(/^פרשת\s*/u,"")).trim();
}
window.HershkopAdminUtils={detectParsha,canvasBlob,parseLotteryInput,parshaFromTitle};
})();
