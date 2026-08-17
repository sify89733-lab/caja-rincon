
(function(){
var reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
var TAX_RATE = 0.10;

function Spring(damping, response){
  this.damping=damping; this.response=response; this.pos=0; this.vel=0; this.raf=null; this.target=0;
}
Spring.prototype.set=function(val){ this.pos=val; this.target=val; if(this.raf){ cancelAnimationFrame(this.raf); this.raf=null; } };
Spring.prototype.to=function(target, vel, onUpdate, onSettle){
  var self=this;
  self.target=target;
  if(vel!==undefined) self.vel=vel;
  if(self.raf) cancelAnimationFrame(self.raf);
  var omega=2*Math.PI/self.response, k=omega*omega, c=2*self.damping*omega;
  var last=performance.now();
  function step(now){
    var dt=Math.min((now-last)/1000,0.032); last=now;
    if(reduceMotion){ self.pos=self.target; self.vel=0; onUpdate(self.pos); self.raf=null; if(onSettle) onSettle(); return; }
    var accel=-k*(self.pos-self.target)-c*self.vel;
    self.vel+=accel*dt; self.pos+=self.vel*dt;
    onUpdate(self.pos);
    if(Math.abs(self.pos-self.target)<0.4 && Math.abs(self.vel)<4){ self.pos=self.target; onUpdate(self.pos); self.raf=null; if(onSettle) onSettle(); return; }
    self.raf=requestAnimationFrame(step);
  }
  self.raf=requestAnimationFrame(step);
};

function chime(freqs){
  try{
    var Ctx = window.AudioContext || window.webkitAudioContext;
    var ctx = window.__actx || (window.__actx = new Ctx());
    var t = ctx.currentTime;
    freqs.forEach(function(f, i){
      var osc=ctx.createOscillator(), gain=ctx.createGain();
      osc.type='sine'; osc.frequency.value=f;
      gain.gain.setValueAtTime(0, t+i*0.09);
      gain.gain.linearRampToValueAtTime(0.09, t+i*0.09+0.015);
      gain.gain.exponentialRampToValueAtTime(0.0001, t+i*0.09+0.32);
      osc.connect(gain); gain.connect(ctx.destination);
      osc.start(t+i*0.09); osc.stop(t+i*0.09+0.34);
    });
  }catch(e){}
}

var CATALOG = {
  Bebidas: [
    {id:'esp', name:'Espresso', price:2.50, icon:'cup'},
    {id:'lat', name:'Latte', price:4.00, icon:'cup'},
    {id:'cap', name:'Capuchino', price:4.00, icon:'cup'},
    {id:'ame', name:'Americano', price:3.00, icon:'cup'},
    {id:'ice', name:'Té helado', price:3.25, icon:'glass'},
    {id:'wat', name:'Agua', price:1.50, icon:'glass'}
  ],
  Panadería: [
    {id:'cro', name:'Croissant', price:3.25, icon:'bread'},
    {id:'muf', name:'Muffin', price:3.00, icon:'bread'},
    {id:'bag', name:'Bagel', price:3.50, icon:'bread'},
    {id:'san', name:'Sándwich', price:6.50, icon:'bread'}
  ],
  Snacks: [
    {id:'coo', name:'Galleta', price:2.25, icon:'cookie'},
    {id:'bro', name:'Brownie', price:3.75, icon:'cookie'}
  ]
};

var ICONS = {
  cup:'<path d="M3 9h13a3 3 0 0 1 0 6h-1"/><path d="M4 9l1 9a2 2 0 0 0 2 2h6a2 2 0 0 0 2-2l1-9"/>',
  glass:'<path d="M6 3h12l-1.5 16a2 2 0 0 1-2 2h-5a2 2 0 0 1-2-2L6 3z"/><path d="M7 8h10"/>',
  bread:'<path d="M4 12a8 5 0 0 1 16 0v5a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2v-5z"/>',
  cookie:'<circle cx="12" cy="12" r="9"/><circle cx="9" cy="10" r="0.8" fill="currentColor"/><circle cx="14" cy="9" r="0.8" fill="currentColor"/><circle cx="13" cy="14" r="0.8" fill="currentColor"/>'
};

function svg(name){ return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">'+ICONS[name]+'</svg>'; }

var cart = [];
var discountActive = false;

var grid = document.getElementById('grid');
var tabsEl = document.getElementById('tabs');
var tabIndicator = document.getElementById('tabIndicator');
var ticket = document.getElementById('ticket');
var emptyState = document.getElementById('emptyState');
var odometer = document.getElementById('odometer');
var subLabel = document.getElementById('subLabel');
var taxLabel = document.getElementById('taxLabel');
var chargeBtn = document.getElementById('chargeBtn');
var voidBtn = document.getElementById('voidBtn');

var categories = Object.keys(CATALOG);
var activeCat = categories[0];

categories.forEach(function(cat, i){
  var btn = document.createElement('button');
  btn.className = 'tab' + (cat===activeCat ? ' active':'');
  btn.textContent = cat;
  btn.setAttribute('role','tab');
  btn.addEventListener('click', function(){ setCategory(cat); });
  tabsEl.appendChild(btn);
});

function setCategory(cat){
  activeCat = cat;
  Array.prototype.forEach.call(tabsEl.querySelectorAll('.tab'), function(t){
    t.classList.toggle('active', t.textContent===cat);
  });
  positionIndicator();
  renderGrid();
}

function positionIndicator(){
  var tabs = tabsEl.querySelectorAll('.tab');
  var active = tabsEl.querySelector('.tab.active');
  if(!active) return;
  tabIndicator.style.width = active.offsetWidth+'px';
  tabIndicator.style.transform = 'translateX('+active.offsetLeft+'px)';
}

function renderGrid(){
  grid.innerHTML = '';
  CATALOG[activeCat].forEach(function(p, i){
    var card = document.createElement('button');
    card.className = 'product enter';
    card.style.animationDelay = (i*35)+'ms';
    card.dataset.id = p.id;
    card.innerHTML =
      '<div class="icon">'+svg(p.icon)+'</div>'+
      '<div class="name">'+p.name+'</div>'+
      '<div class="price">$'+p.price.toFixed(2)+'</div>'+
      '<div class="pop">+1</div>';
    card.addEventListener('click', function(){ addToCart(p); bump(card); flyToCart(card, p); });
    grid.appendChild(card);
  });
}

function flyToCart(card, p){
  if(reduceMotion) return;
  var iconEl = card.querySelector('.icon');
  var startRect = iconEl.getBoundingClientRect();
  var endRect = ticket.getBoundingClientRect();
  var endX = endRect.left+28, endY = endRect.top+18;
  var clone = document.createElement('div');
  clone.className = 'fly-clone';
  clone.innerHTML = svg(p.icon);
  clone.style.left = startRect.left+'px';
  clone.style.top = startRect.top+'px';
  document.body.appendChild(clone);

  var sx = new Spring(0.82, 0.46), sy = new Spring(0.82, 0.46), sScale = new Spring(1.0, 0.4);
  sx.set(startRect.left); sy.set(startRect.top); sScale.set(1);
  var scale = 1;
  function render(){
    clone.style.transform = 'translate('+(sx.pos-startRect.left)+'px,'+(sy.pos-startRect.top)+'px) scale('+scale+')';
  }
  sScale.to(0.3, 0, function(v){ scale=v; render(); });
  sy.to(endY, -60, function(v){ sy.pos=v; render(); });
  sx.to(endX, 40, function(v){ sx.pos=v; render(); }, function(){
    clone.style.transition='opacity 160ms var(--ease-out)';
    clone.style.opacity='0';
    setTimeout(function(){ clone.remove(); }, 170);
  });
}

function bump(card){
  card.classList.add('bump');
  setTimeout(function(){ card.classList.remove('bump'); }, 420);
}

function addToCart(p){
  var existing = cart.find(function(c){ return c.id===p.id; });
  if(existing){ existing.qty++; }
  else{ cart.push({id:p.id, name:p.name, price:p.price, qty:1}); }
  renderTicket(true);
  updateTotals();
}

function changeQty(id, delta){
  var item = cart.find(function(c){ return c.id===id; });
  if(!item) return;
  item.qty += delta;
  if(item.qty<=0){ removeItem(id); return; }
  renderTicket(false);
  updateTotals();
  var row = ticket.querySelector('.cart-item[data-id="'+id+'"] .qty');
  if(row && !reduceMotion){
    row.classList.remove('pop');
    void row.offsetWidth;
    row.classList.add('pop');
    setTimeout(function(){ row.classList.remove('pop'); }, 260);
  }
}

function removeItem(id, el){
  function finish(){
    cart = cart.filter(function(c){ return c.id!==id; });
    renderTicket(false);
    updateTotals();
  }
  if(el && !reduceMotion){
    el.style.transition = 'transform 220ms var(--ease-out), opacity 220ms var(--ease-out), height 220ms var(--ease-out), padding 220ms var(--ease-out), margin 220ms var(--ease-out)';
    el.style.transform = 'translateX(-100%)';
    el.style.opacity = '0';
    setTimeout(function(){
      el.style.height = '0px'; el.style.paddingTop='0'; el.style.paddingBottom='0'; el.style.borderBottom='none'; el.style.overflow='hidden';
      setTimeout(finish, 210);
    }, 200);
  } else { finish(); }
}

function renderTicket(justAdded){
  var existingIds = Array.prototype.map.call(ticket.querySelectorAll('.cart-item'), function(n){return n.dataset.id;});
  if(cart.length===0){
    ticket.innerHTML='';
    ticket.appendChild(emptyState);
    return;
  }
  if(emptyState.parentNode===ticket) ticket.removeChild(emptyState);

  cart.forEach(function(item, idx){
    var row = ticket.querySelector('.cart-item[data-id="'+item.id+'"]');
    if(!row){
      row = buildRow(item);
      row.style.opacity='0';
      row.style.transform='translateY(8px)';
      ticket.appendChild(row);
      requestAnimationFrame(function(){
        row.style.transition='opacity 220ms var(--ease-out), transform 220ms var(--ease-out)';
        row.style.opacity='1';
        row.style.transform='translateY(0)';
      });
    } else {
      row.querySelector('.qty').textContent = item.qty;
      row.querySelector('.ci-total').textContent = '$'+(item.price*item.qty).toFixed(2);
      ticket.appendChild(row);
    }
  });
}

function buildRow(item){
  var row = document.createElement('div');
  row.className = 'cart-item';
  row.dataset.id = item.id;
  row.innerHTML =
    '<div class="del-bg">Eliminar</div>'+
    '<div class="cart-item-inner">'+
      '<div class="ci-name"><span class="n">'+item.name+'</span><span class="p">$'+item.price.toFixed(2)+' c/u</span></div>'+
      '<div class="stepper">'+
        '<button class="minus">–</button>'+
        '<span class="qty">'+item.qty+'</span>'+
        '<button class="plus">+</button>'+
      '</div>'+
      '<div class="ci-total">$'+(item.price*item.qty).toFixed(2)+'</div>'+
    '</div>';
  wireStepperHold(row.querySelector('.minus'), function(){ changeQty(item.id,-1); });
  wireStepperHold(row.querySelector('.plus'), function(){ changeQty(item.id,1); });
  wireSwipe(row, item.id);
  return row;
}

function wireStepperHold(btn, action){
  var timeout=null, interval=null, ticks=0;
  function clear(){ clearTimeout(timeout); clearInterval(interval); timeout=null; interval=null; ticks=0; }
  btn.addEventListener('pointerdown', function(e){
    e.preventDefault();
    action();
    timeout = setTimeout(function(){
      interval = setInterval(function(){
        ticks++;
        action();
        if(ticks===8 && interval){ clearInterval(interval); interval=setInterval(action, 60); }
      }, 130);
    }, 420);
  });
  ['pointerup','pointerleave','pointercancel'].forEach(function(ev){ btn.addEventListener(ev, clear); });
}

function wireSwipe(row, id){
  var inner = row.querySelector('.cart-item-inner');
  var delBg = row.querySelector('.del-bg');
  var startX=0, curX=0, dragging=false, startTransform=0;

  inner.addEventListener('pointerdown', function(e){
    dragging=true;
    inner.setPointerCapture(e.pointerId);
    startX = e.clientX;
    startTransform = curX;
  });
  inner.addEventListener('pointermove', function(e){
    if(!dragging) return;
    var delta = e.clientX-startX;
    var raw = startTransform+delta;
    if(raw>0){ raw = rubber(raw, 80); }
    curX = Math.max(raw, -140);
    inner.style.transform = 'translateX('+curX+'px)';
    delBg.style.opacity = Math.min(Math.abs(Math.min(curX,0))/90, 1);
  });
  function end(){
    if(!dragging) return;
    dragging=false;
    inner.style.transition='transform 260ms var(--ease-out)';
    if(curX < -70){
      removeItem(id, row);
    } else {
      curX=0;
      inner.style.transform='translateX(0)';
      delBg.style.opacity=0;
    }
    setTimeout(function(){ inner.style.transition=''; },270);
  }
  inner.addEventListener('pointerup', end);
  inner.addEventListener('pointercancel', end);
}

function rubber(over, dim, c){ c=c||0.55; return (over*dim*c)/(dim+c*Math.abs(over)); }

function updateTotals(){
  var subtotal = cart.reduce(function(s,c){ return s+c.price*c.qty; },0);
  var discount = discountActive ? subtotal*0.10 : 0;
  var taxed = subtotal-discount;
  var tax = taxed*TAX_RATE;
  var total = taxed+tax;
  subLabel.textContent = '$ '+(subtotal-discount).toFixed(2)+(discountActive? '  (-10%)':'');
  taxLabel.textContent = '$ '+tax.toFixed(2);
  chargeBtn.disabled = cart.length===0;
  setOdometer(total);
  window.__total = total;
  window.__saleBreakdown = { subtotal: subtotal, discount: discount, tax: tax, total: total };
}

var lastDigits = null;
function setOdometer(total){
  var str = '$'+total.toFixed(2);
  var chars = str.split('');
  if(!lastDigits || lastDigits.length!==chars.length){
    odometer.innerHTML='';
    chars.forEach(function(ch){
      var isDigit = ch>='0' && ch<='9';
      var d = document.createElement('div');
      d.className = 'digit'+(isDigit?'':' sym');
      if(isDigit){
        var strip=document.createElement('div');
        strip.className='strip';
        for(var n=0;n<10;n++){ var s=document.createElement('span'); s.textContent=n; strip.appendChild(s); }
        strip.style.transform='translateY('+(-parseInt(ch,10)*34)+'px)';
        d.appendChild(strip);
        d.dataset.val = ch;
      } else {
        d.innerHTML='<span>'+ch+'</span>';
      }
      odometer.appendChild(d);
    });
  } else {
    var digitEls = odometer.querySelectorAll('.digit:not(.sym)');
    var digitChars = chars.filter(function(ch){ return ch>='0'&&ch<='9'; });
    var count=0;
    digitEls.forEach(function(d, i){
      var newVal = digitChars[i];
      if(d.dataset.val!==newVal){
        var strip = d.querySelector('.strip');
        var delay = (digitEls.length-1-i)*30;
        strip.style.setProperty('--stagger', delay+'ms');
        strip.style.transform='translateY('+(-parseInt(newVal,10)*34)+'px)';
        d.dataset.val=newVal;
      }
    });
  }
  lastDigits = chars;
}

document.getElementById('discountBtn').addEventListener('click', function(){ discountActive=true; updateTotals(); });
document.getElementById('clearDiscountBtn').addEventListener('click', function(){ discountActive=false; updateTotals(); });

voidBtn.addEventListener('click', function(){
  if(cart.length===0) return;
  openModal('confirmModal');
});
document.getElementById('cancelVoid').addEventListener('click', function(){ closeModal('confirmModal'); });
document.getElementById('okVoid').addEventListener('click', function(){
  cart=[]; discountActive=false; renderTicket(false); updateTotals(); closeModal('confirmModal');
});

function openModal(id){ document.getElementById(id).classList.add('show'); }
function closeModal(id){ document.getElementById(id).classList.remove('show'); }

var scrim = document.getElementById('scrim');
var sheet = document.getElementById('sheet');
var sheetOpen=false;
var selectedMethod=null;
var sheetPos=0, sheetVel=0, sheetRaf=null;
var SHEET_OPEN_Y=0, SHEET_CLOSED_Y=100;

function applySheet(percent){ sheet.style.transform='translateY('+percent+'%)'; }
applySheet(100);

function springSheet(target, vel){
  if(sheetRaf) cancelAnimationFrame(sheetRaf);
  var damping=1.0, response=0.36;
  var omega=2*Math.PI/response, k=omega*omega, c=2*damping*omega;
  var v=vel||0, pos=sheetPos, last=performance.now();
  function step(now){
    var dt=Math.min((now-last)/1000,0.032); last=now;
    if(reduceMotion){ sheetPos=target; applySheet(target); sheetRaf=null; onSheetSettled(target); return; }
    var accel=-k*(pos-target)-c*v;
    v+=accel*dt; pos+=v*dt;
    sheetPos=pos; applySheet(pos);
    if(Math.abs(pos-target)<0.3 && Math.abs(v)<3){ sheetPos=target; applySheet(target); sheetRaf=null; onSheetSettled(target); return; }
    sheetRaf=requestAnimationFrame(step);
  }
  sheetRaf=requestAnimationFrame(step);
}
function onSheetSettled(target){
  if(target>=95){ sheetOpen=false; scrim.classList.remove('show'); }
}

function openSheet(){
  document.getElementById('sheetTotal').textContent = '$'+(window.__total||0).toFixed(2);
  scrim.classList.add('show');
  sheetOpen=true;
  springSheet(0, -800);
}
function closeSheet(){
  scrim.classList.add('show');
  springSheet(100, 400);
}

chargeBtn.addEventListener('click', openSheet);
scrim.addEventListener('click', function(){ if(sheetOpen) closeSheet(); });

var grabber = sheet.querySelector('.grabber');
var dragStartY=0, dragStartPos=0, dragging=false, history=[];
function sheetDown(e){
  if(sheetRaf) cancelAnimationFrame(sheetRaf);
  dragging=true; dragStartY=e.clientY; dragStartPos=sheetPos; history=[{y:e.clientY,t:performance.now()}];
  sheet.setPointerCapture(e.pointerId);
}
function sheetMove(e){
  if(!dragging) return;
  var deltaPercent = ((e.clientY-dragStartY)/window.innerHeight)*100;
  var raw = dragStartPos+deltaPercent;
  if(raw<0) raw = rubber(raw, 30);
  sheetPos = Math.max(raw, -20);
  applySheet(sheetPos);
  history.push({y:e.clientY,t:performance.now()});
  if(history.length>5) history.shift();
}
function sheetUp(){
  if(!dragging) return;
  dragging=false;
  var v=0;
  if(history.length>=2){
    var a=history[0], b=history[history.length-1];
    var dt=(b.t-a.t)/1000;
    if(dt>0) v=((b.y-a.y)/window.innerHeight*100)/dt;
  }
  var target = (sheetPos>30 || v>60) ? 100 : 0;
  springSheet(target, v);
}
grabber.addEventListener('pointerdown', sheetDown);
sheet.addEventListener('pointermove', sheetMove);
sheet.addEventListener('pointerup', sheetUp);
sheet.addEventListener('pointercancel', sheetUp);

var payMethods = document.getElementById('payMethods');
var payHighlight = document.createElement('div');
payHighlight.className = 'pay-highlight';
payMethods.insertBefore(payHighlight, payMethods.firstChild);
var payX = new Spring(0.86, 0.34);

function moveHighlight(el, first){
  var pRect = payMethods.getBoundingClientRect();
  var eRect = el.getBoundingClientRect();
  var x = eRect.left-pRect.left;
  payHighlight.style.width = eRect.width+'px';
  payHighlight.style.opacity = '1';
  if(first){
    payX.set(x);
    payHighlight.style.transform = 'translateX('+x+'px)';
  } else {
    payX.to(x, undefined, function(v){ payHighlight.style.transform='translateX('+v+'px)'; });
  }
}

payMethods.querySelectorAll('.pay-method').forEach(function(el){
  el.addEventListener('click', function(){
    var already = el.classList.contains('sel');
    payMethods.querySelectorAll('.pay-method').forEach(function(m){ m.classList.remove('sel'); });
    el.classList.add('sel');
    selectedMethod = el.dataset.m;
    moveHighlight(el, !already && payHighlight.style.opacity!=='1');
  });
});

var confirmBtn = document.getElementById('confirmPay');
confirmBtn.addEventListener('click', function(){
  if(!selectedMethod){
    var cashEl = payMethods.querySelector('[data-m="cash"]');
    cashEl.classList.add('sel'); selectedMethod='cash'; moveHighlight(cashEl, true);
    return;
  }
  if(confirmBtn.classList.contains('processing') || confirmBtn.classList.contains('success')) return;
  var amt = window.__total||0;
  var breakdown = window.__saleBreakdown || { subtotal:amt, discount:0, tax:0, total:amt };
  var saleItems = cart.map(function(c){ return { name:c.name, price:c.price, qty:c.qty }; });
  var method = selectedMethod;

  confirmBtn.classList.add('processing');
  if(window.__persistSale){
    window.__persistSale({
      items: saleItems,
      subtotal: breakdown.subtotal,
      discount: breakdown.discount,
      tax: breakdown.tax,
      total: breakdown.total,
      paymentMethod: method
    });
  }
  setTimeout(function(){
    confirmBtn.classList.remove('processing');
    confirmBtn.classList.add('success');
    chime([880, 1320]);
    setTimeout(function(){
      closeSheet();
      setTimeout(function(){
        document.getElementById('successAmt').textContent = '$'+amt.toFixed(2);
        document.getElementById('successLayer').classList.add('show');
        setTimeout(function(){
          document.getElementById('successLayer').classList.remove('show');
          cart=[]; discountActive=false; renderTicket(false); updateTotals();
          payMethods.querySelectorAll('.pay-method').forEach(function(m){ m.classList.remove('sel'); });
          payHighlight.style.opacity='0';
          selectedMethod=null;
          confirmBtn.classList.remove('success');
        }, 1400);
      }, 260);
    }, 500);
  }, 700);
});

function tickClock(){
  var d=new Date();
  document.getElementById('clock').textContent = d.toLocaleTimeString('es-ES');
}
tickClock();
setInterval(tickClock, 1000);

renderGrid();
updateTotals();
requestAnimationFrame(positionIndicator);
window.addEventListener('resize', positionIndicator);

/* =========================================================
   AUTENTICACIÓN (backend real) + PERSISTENCIA DE VENTAS
   ========================================================= */

function validEmail(v){ return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v); }

async function api(path, opts){
  opts = opts || {};
  var resp = await fetch(path, Object.assign({
    headers: { 'Content-Type': 'application/json' },
    credentials: 'same-origin'
  }, opts));
  var data = null;
  try{ data = await resp.json(); }catch(e){}
  return { ok: resp.ok, status: resp.status, data: data || {} };
}

function showToast(kind, msg){
  var t = document.getElementById('toast');
  var icon = document.getElementById('toastIcon');
  document.getElementById('toastMsg').textContent = msg;
  t.className = 'toast '+kind;
  icon.innerHTML = kind==='ok'
    ? '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><path d="M5 13l4 4L19 7"/></svg>'
    : '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><path d="M6 6l12 12M18 6L6 18"/></svg>';
  requestAnimationFrame(function(){ t.classList.add('show'); });
  clearTimeout(showToast._t);
  showToast._t = setTimeout(function(){ t.classList.remove('show'); }, 4600);
}

/* ---- UI wiring ---- */
var authMode = 'login';
var authTabs = document.getElementById('authTabs');
var authTabIndicator = document.getElementById('authTabIndicator');
var fPass2 = document.getElementById('fPass2');
var authSwitch = document.getElementById('authSwitch');
var authSubmit = document.getElementById('authSubmit');
var authSubmitLabel = document.getElementById('authSubmitLabel');
var authError = document.getElementById('authError');
var authCard = document.getElementById('authCard');

function setAuthMode(mode){
  authMode = mode;
  Array.prototype.forEach.call(authTabs.querySelectorAll('.auth-tab'), function(t){
    t.classList.toggle('active', t.dataset.mode===mode);
  });
  authTabIndicator.style.transform = mode==='login' ? 'translateX(0)' : 'translateX(100%)';
  fPass2.style.display = mode==='register' ? '' : 'none';
  authSubmitLabel.textContent = mode==='register' ? 'Crear cuenta' : 'Entrar';
  document.getElementById('authPass').setAttribute('autocomplete', mode==='register'?'new-password':'current-password');
  authSwitch.innerHTML = mode==='login'
    ? '¿No tienes cuenta? <button type="button" id="switchToRegister">Regístrate</button>'
    : '¿Ya tienes cuenta? <button type="button" id="switchToLogin">Inicia sesión</button>';
  clearAuthError();
  wireSwitchLink();
}
function wireSwitchLink(){
  var toReg = document.getElementById('switchToRegister');
  var toLog = document.getElementById('switchToLogin');
  if(toReg) toReg.addEventListener('click', function(){ setAuthMode('register'); });
  if(toLog) toLog.addEventListener('click', function(){ setAuthMode('login'); });
}
wireSwitchLink();
Array.prototype.forEach.call(authTabs.querySelectorAll('.auth-tab'), function(t){
  t.addEventListener('click', function(){ setAuthMode(t.dataset.mode); });
});

function showAuthError(msg){
  authError.textContent = msg;
  authError.classList.add('show');
  authCard.classList.remove('shake'); void authCard.offsetWidth; authCard.classList.add('shake');
}
function clearAuthError(){ authError.classList.remove('show'); authError.textContent=''; }

function setAuthBtn(state){
  authSubmit.classList.remove('processing','success');
  if(state==='processing') authSubmit.classList.add('processing');
  if(state==='success') authSubmit.classList.add('success');
}

async function enterApp(email){
  document.getElementById('userEmailLabel').textContent = email;
  document.getElementById('userAvatar').textContent = email.charAt(0).toUpperCase();
  document.getElementById('authScreen').classList.add('leaving');
  document.getElementById('mainApp').classList.add('enter');
  setTimeout(function(){ document.getElementById('authScreen').style.display='none'; }, 450);
  refreshTodayStats();
}

async function refreshTodayStats(){
  var r = await api('/api/sales/today');
  var el = document.getElementById('todayStats');
  if(r.ok){ el.textContent = 'Hoy: '+r.data.count+' ventas · $'+Number(r.data.revenue||0).toFixed(2); }
}

document.getElementById('authForm').addEventListener('submit', async function(e){
  e.preventDefault();
  clearAuthError();
  var email = document.getElementById('authEmail').value.trim().toLowerCase();
  var pass = document.getElementById('authPass').value;
  var pass2 = document.getElementById('authPass2').value;

  if(!validEmail(email)){ showAuthError('Introduce un correo válido.'); return; }
  if(pass.length < 6){ showAuthError('La contraseña debe tener al menos 6 caracteres.'); return; }

  if(authMode==='register'){
    if(pass !== pass2){ showAuthError('Las contraseñas no coinciden.'); return; }

    setAuthBtn('processing');
    var r = await api('/api/register', { method:'POST', body: JSON.stringify({ email:email, password:pass }) });
    if(!r.ok){ setAuthBtn('idle'); showAuthError(r.data.error || 'No se pudo crear la cuenta.'); return; }

    setAuthBtn('success');
    setTimeout(function(){
      if(r.data.emailSent){ showToast('ok', 'Correo de confirmación enviado a '+email); }
      else{ showToast('bad', 'Cuenta creada, pero el correo no se pudo enviar'+(r.data.emailNote ? ' ('+r.data.emailNote+')':'')+'.'); }
      enterApp(email);
      setTimeout(function(){ setAuthBtn('idle'); document.getElementById('authForm').reset(); }, 600);
    }, 500);

  } else {
    setAuthBtn('processing');
    var r2 = await api('/api/login', { method:'POST', body: JSON.stringify({ email:email, password:pass }) });
    if(!r2.ok){ setAuthBtn('idle'); showAuthError(r2.data.error || 'No se pudo iniciar sesión.'); return; }

    setAuthBtn('success');
    setTimeout(function(){
      enterApp(email);
      setTimeout(function(){ setAuthBtn('idle'); document.getElementById('authForm').reset(); }, 600);
    }, 450);
  }
});

document.getElementById('logoutBtn').addEventListener('click', async function(){
  await api('/api/logout', { method:'POST' });
  document.getElementById('mainApp').classList.remove('enter');
  var authScreen = document.getElementById('authScreen');
  authScreen.style.display = 'flex';
  requestAnimationFrame(function(){ authScreen.classList.remove('leaving'); });
  setAuthMode('login');
});

(async function initSession(){
  var r = await api('/api/session');
  if(r.ok && r.data.email){ await enterApp(r.data.email); }
})();

/* ---- Guardar cada venta cobrada en la base de datos ---- */
window.__persistSale = async function(payload){
  var r = await api('/api/sales', { method:'POST', body: JSON.stringify(payload) });
  if(r.ok) refreshTodayStats();
  return r.ok;
};

})();
