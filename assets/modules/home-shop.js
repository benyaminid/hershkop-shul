var GLOBAL_DISCOUNT=0,GLOBAL_DISCOUNT_MIN_PRICE=0;
function isDiscountEligible(price){return GLOBAL_DISCOUNT>0&&(Number(price)||0)>=GLOBAL_DISCOUNT_MIN_PRICE}
function discountedPrice(price){var p=Number(price)||0;return isDiscountEligible(p)?Math.round(p*(100-GLOBAL_DISCOUNT))/100:p}
var PRODUCTS=[];
var TIERS={"100":"מוצרים עד 100 הרשקלים","250":"מוצרים עד 250 הרשקלים","over":"מוצרים מעל 250 הרשקלים","all":"כל המחירים"};
var cart={},filter="all",tagFilter="all";
function tier(p){return p<=100?"100":p<=250?"250":"over"}
function fmt(n){return (Number(n)||0).toLocaleString("he-IL",{maximumFractionDigits:2})+" הרשקלים"}
function card(x){
  var q=cart[x.id]||0,shownPrice=discountedPrice(x.p),shopLocked=window.HSShopGoogleAuthenticated!==true,lockAttrs=shopLocked?' aria-disabled="true" class="shop-cart-locked" style="background:#777!important;color:#eee!important;opacity:.65;cursor:not-allowed"':'';
  var tags=Array.isArray(x.tags)?x.tags:[];
  var ribbons=(x.t||tags.includes("מבצע")?'<span class="ribbon sale"><span>מבצע</span></span>':'')+(tags.includes("חדש")?'<span class="ribbon new"><span>חדש</span></span>':'');
  return '<div class="card"><div class="ph">'+pic(x)+(ribbons?'<div class="ribbons">'+ribbons+'</div>':'')+'</div><h3>'+em(x.n)+'</h3>'+(x.d?'<div class="stk">'+em(x.d)+'</div>':'')+'<div class="cb"><div class="price">'+(isDiscountEligible(x.p)?'<s>'+fmt(x.p)+'</s> <strong>'+fmt(shownPrice)+'</strong><small class="discount-note">('+GLOBAL_DISCOUNT+'% הנחה)</small>':fmt(shownPrice))+'</div><div class="purchase-row">'+stk(x)+'<div class="qty"><button data-a="plus" data-id="'+x.id+'" aria-label="הוסף"'+lockAttrs+'>+</button><b>'+q+'</b><button data-a="minus" data-id="'+x.id+'" aria-label="הסר"'+lockAttrs+'>−</button></div></div></div></div>';
}
function list(t,tag){return PRODUCTS.filter(function(x){var tags=Array.isArray(x.tags)?x.tags:[];var matchesTag=tag==="all"||(tag==="sale"&&(x.t||tags.includes("מבצע")))||(tag==="new"&&tags.includes("חדש"));return !x.h&&(x.s==null||x.s>0||x.z)&&(t==="all"||tier(discountedPrice(x.p))===t)&&matchesTag}).sort(function(a,b){return a.p-b.p}).map(card).join("")}
function renderChips(){
  var h="";for(var k in TIERS){h+='<button class="chip'+(k===filter?' on':'')+'" data-f="'+k+'">'+TIERS[k].replace("מוצרים ","")+'</button>'}
  document.getElementById("chips").innerHTML=h;
}
function renderTagFilters(){var choices=[["all","כל המוצרים"],["new","מוצרים חדשים"],["sale","מוצרים במבצע"]];document.getElementById("tagfilters").innerHTML=choices.map(function(c){return '<button type="button" class="chip'+(tagFilter===c[0]?" on":"")+'" data-tag="'+c[0]+'">'+c[1]+'</button>'}).join("");}

function render(){
  
  if(page.indexOf("shop-")===0){document.getElementById("shopgrid").innerHTML=list(page.slice(5),tagFilter)}
  var n=0,t=0;PRODUCTS.forEach(function(x){var q=cart[x.id]||0;n+=q;t+=q*discountedPrice(x.p)});t=Math.floor(t);
  document.getElementById("cartbar").style.display=n?"block":"none";
  document.getElementById("cartsum").textContent=n+" פריטים · "+fmt(t);
  document.getElementById("total").textContent=fmt(t);
  var L="";PRODUCTS.forEach(function(x){var q=cart[x.id]||0;if(q)L+='<div class="row"><span>'+x.n+' × '+q+'</span><span>'+(isDiscountEligible(x.p)?'<s>'+fmt(q*x.p)+'</s> ':'')+fmt(q*discountedPrice(x.p))+'</span></div>'});
  document.getElementById("lines").innerHTML=L||"<p>העגלה ריקה.</p>";
}
