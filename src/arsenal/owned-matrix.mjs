/**
 * Pure HTML renderer for each selectable socket column. Uses escaped labels and independent selected, active, enhanced, and busy states.
 */
// One icon per actually selectable plug; the Cartesian product is represented by columns, not rows.
const escapeHTML=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[c]);
/** Render a matrix of actual socket options. The caller supplies perk lookup and safe image markup; a busy action disables buttons. */
export function ownedMatrixMarkup(columns,selection,perkFor,imageFor,busy=false){
 if(!columns.length)return '<p class="empty">Bungie did not expose active/selectable weapon sockets for this item. Refresh before equipping.</p>';
 return columns.map(column=>{
  const heading=escapeHTML(column.label);
  const buttons=column.ids.map(id=>{
   const p=perkFor(id),chosen=selection[column.index]===id,active=id===column.active,enhanced=!!p.enhanced;
   const name=escapeHTML(p.name),label=name+(active?' · Active in game':'')+(enhanced?' · Enhanced':'');
   const icon=imageFor(p.icon,'matrix-icon','')||'<span class="matrix-fallback" aria-hidden="true">'+escapeHTML(String(p.name||'?').trim().slice(0,2).toUpperCase())+'</span>';
   return '<button type="button" class="matrix-perk'+(chosen?' selected':'')+(active?' game-active':'')+(enhanced?' enhanced':'')+'" data-perk="'+id+'" title="'+label+'" aria-label="'+label+'" aria-pressed="'+chosen+'" '+(busy?'disabled':'')+'>'+icon+'<span class="matrix-active-dot" aria-hidden="true" '+(active?'':'hidden')+'></span>'+'</button>';
  }).join('');
  return '<div class="matrix-column" role="group" aria-label="'+heading+'" data-index="'+column.index+'"><div class="matrix-column-heading"><b>'+heading+'</b><small>'+column.ids.length+'</small></div><div class="matrix-column-icons">'+buttons+'</div></div>';
 }).join('');
}
