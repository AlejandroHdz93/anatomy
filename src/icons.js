import {anatomy} from './anatomy-icons.js';
import {ui} from './ui-icons.js';
const paths={
// Trazos propios: solo las vistas de la ilustración (cubo con la cara observada resaltada).
viewOblique:'<path stroke-opacity=".45" d="M3 9h11v11H3zM10 3h11v11H10zM3 9l7-6m4 6 7-6m-7 17 7-6M3 20l7-6"/><path d="M3 9h11v11H3z" fill="currentColor" fill-opacity=".4"/><path d="M14 9l7-6v11l-7 6z" fill="currentColor" fill-opacity=".9"/>',
viewFront:'<path stroke-opacity=".45" d="M3 9h11v11H3zM10 3h11v11H10zM3 9l7-6m4 6 7-6m-7 17 7-6M3 20l7-6"/><path d="M3 9h11v11H3z" fill="currentColor" fill-opacity=".9"/>',
viewSide:'<path stroke-opacity=".45" d="M3 9h11v11H3zM10 3h11v11H10zM3 9l7-6m4 6 7-6m-7 17 7-6M3 20l7-6"/><path d="M14 9l7-6v11l-7 6z" fill="currentColor" fill-opacity=".9"/>',
viewBack:'<path stroke-opacity=".45" d="M3 9h11v11H3zM10 3h11v11H10zM3 9l7-6m4 6 7-6m-7 17 7-6M3 20l7-6"/><path d="M10 3h11v11H10z" fill="currentColor" fill-opacity=".9"/><path stroke-opacity=".45" d="M3 9h11v11H3z"/>'
};
// Figuras sólidas del sitio CDA (retícula de 200): pestañas, paneles y flechas de los botones.
const cda={
explore:'<path fill-rule="evenodd" d="M100 0A100 100 0 0 1 100 200A100 100 0 0 1 100 0ZM156 44L82 82L44 156L118 118Z"/>',
study:'<path d="M100 18L200 74L100 130L0 74Z"/><path d="M36 112L100 148L164 112V142A64 42 0 0 1 36 142Z"/>',
library:'<path d="M0 0H56V200H0ZM72 50H128V200H72ZM144 200V56A56 56 0 0 1 200 0V200Z"/>',
model:'<path d="M100 0L190 48L100 96L10 48Z"/><path d="M4 62L93 110V200L4 152Z"/><path d="M196 62L107 110V200L196 152Z"/>',
sheet:'<path fill-rule="evenodd" d="M100 0A100 100 0 0 1 100 200A100 100 0 0 1 100 0ZM100 40A16 16 0 0 0 100 72A16 16 0 0 0 100 40ZM86 88H114V158H86Z"/>',
panelLeft:'<path fill-rule="evenodd" d="M28 16H172A28 28 0 0 1 200 44V156A28 28 0 0 1 172 184H28A28 28 0 0 1 0 156V44A28 28 0 0 1 28 16ZM82 36V164H172A8 8 0 0 0 180 156V44A8 8 0 0 0 172 36Z"/>',
panelRight:'<path fill-rule="evenodd" d="M28 16H172A28 28 0 0 1 200 44V156A28 28 0 0 1 172 184H28A28 28 0 0 1 0 156V44A28 28 0 0 1 28 16ZM28 36A8 8 0 0 0 20 44V156A8 8 0 0 0 28 164H118V36Z"/>',
arrowRight:'<path d="M106 22L184 100L106 178L86 158L130 114H16V86H130L86 42Z"/>',
arrowLeft:'<path d="M94 22L16 100L94 178L114 158L70 114H184V86H70L114 42Z"/>',
arrowDown:'<path d="M22 106L100 184L178 106L158 86L114 130V16H86V130L42 86Z"/>'
};
export function icon(name){
  if(cda[name])return `<svg class="solid" viewBox="0 0 200 200" aria-hidden="true">${cda[name]}</svg>`;
  if(paths[name])return `<svg viewBox="0 0 24 24" aria-hidden="true">${paths[name]}</svg>`;
  if(anatomy[name])return `<svg class="solid" viewBox="0 0 48 48" aria-hidden="true">${anatomy[name]}</svg>`;
  return `<svg class="solid" viewBox="0 -960 960 960" aria-hidden="true">${ui[name]||ui.info}</svg>`;
}
export function hydrateIcons(root=document){root.querySelectorAll('[data-icon]').forEach(el=>el.innerHTML=icon(el.dataset.icon));}
