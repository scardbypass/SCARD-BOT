const {state,save}=require('./store');
const today=()=>new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Jakarta',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
function stock(){const s=state.settings;if(!s.stock3bf){s.stock3bf={daily:10,date:today(),capacity:10,reservations:{}};save()}const c=s.stock3bf;if(c.date!==today()){c.date=today();c.capacity=c.daily;for(const [id,r] of Object.entries(c.reservations)){if(r.status==='success'&&r.date!==c.date)delete c.reservations[id]}save()}return c}
function used(c){return Object.values(c.reservations).filter(r=>r.status==='pending'||(r.status==='success'&&r.date===c.date)).length}
function available(){const c=stock();return Math.max(0,c.capacity-used(c))}
function reserve(id){const c=stock();if(c.reservations[id])return c.reservations[id].status==='pending';if(!available())return false;c.reservations[id]={status:'pending',date:today()};save();return true}
function settle(id){const c=stock(),r=c.reservations[id];if(!r||r.status!=='pending')return false;r.status='success';r.date=today();save();return true}
function release(id){const c=stock();if(c.reservations[id]?.status!=='pending')return false;delete c.reservations[id];save();return true}
function validate(n,min=0){if(!Number.isSafeInteger(n)||n<min)throw Error('Nominal stok tidak valid')}
function add(n){validate(n,1);const c=stock();validate(c.capacity+n);c.capacity+=n;save();return available()}
function set(n){validate(n);const c=stock();validate(used(c)+n);c.capacity=used(c)+n;save();return available()}
function daily(n){validate(n);stock().daily=n;save();return n}
module.exports={stock,available,reserve,settle,release,add,set,daily};
