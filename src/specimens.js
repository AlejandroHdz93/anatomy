// Piezas de estudio: modelos que provienen de otro cuerpo y por eso se muestran aparte, nunca dentro del atlas.
// Cada parte se comporta como una estructura más (seleccionar, aislar, medir, cortar), pero no cuenta entre las del catálogo.
// `from`: fichas del cuerpo que ofrecen abrirla. `apart`: hacia dónde se separa cada parte, en metros al 100 %.
const lung={system:'respiratory',specimen:'lungs',kind:'Lóbulo pulmonar',source:'22-2-the-lungs'};
export const specimens={
  lungs:{
    id:'lungs',name:'Lóbulos pulmonares',file:'specimen-lungs.glb',bytes:303752,sha256:'3272b09c68f560d2facb8f4a8c10558998a6bbf5978c731cad0d3373df24990e',from:['right-lung','left-lung'],
    button:'Explorar los lóbulos',detail:'Cinco lóbulos, en una pieza aparte',all:'Ver los cinco lóbulos',separate:'Separación de los lóbulos',separateHint:'Separa los lóbulos para ver sus fisuras y las caras que quedan ocultas.',
    body:'Hombre Visible',dataset:'Human Reference Atlas 1.4 · CC BY 4.0',
    credit:['Human Reference Atlas 1.4 · K. Browne y H. Schlehlein','CC BY 4.0 · Datos: Visible Human Male (NLM) · Geometría adaptada'],
    note:'Este pulmón proviene de otro cuerpo, el Hombre Visible. Se muestra aparte porque no encaja con el tórax de este atlas. Sus colores solo distinguen los lóbulos.',
    parts:[
      {...lung,id:'lobe-right-upper',name:'Lóbulo superior derecho',short:'Superior derecho',latin:'Lobus superior pulmonis dextri',color:'#3d7ea6',apart:[-.045,.065,.012],fma:['FMA7338','FMA7339','FMA7359'],segments:['Apical','Posterior','Anterior'],region:'Pulmón derecho, arriba',
        description:'Lóbulo más alto del pulmón derecho. Su vértice asoma por encima de la primera costilla, en la base del cuello. La fisura horizontal lo separa del lóbulo medio y la fisura oblicua, del inferior.',
        function:'Participa en el intercambio de gases. Recibe el aire por el bronquio lobular superior derecho.',related:['lobe-right-middle','lobe-right-lower','right-bronchus','right-lung']},
      {...lung,id:'lobe-right-middle',name:'Lóbulo medio derecho',short:'Medio derecho',latin:'Lobus medius pulmonis dextri',color:'#cf9a2e',apart:[-.05,-.012,.075],fma:['FMA7361','FMA7360'],segments:['Lateral','Medial'],region:'Pulmón derecho, por delante',
        description:'El más pequeño de los tres lóbulos derechos. Ocupa la parte anterior del pulmón, entre la fisura horizontal, por arriba, y la fisura oblicua, por abajo y por detrás.',
        function:'Participa en el intercambio de gases. El pulmón izquierdo no tiene lóbulo medio: su zona equivalente es la língula del lóbulo superior.',related:['lobe-right-upper','lobe-right-lower','lobe-left-upper','right-lung']},
      {...lung,id:'lobe-right-lower',name:'Lóbulo inferior derecho',short:'Inferior derecho',latin:'Lobus inferior pulmonis dextri',color:'#a94a5c',apart:[-.045,-.055,-.05],fma:['FMA7366','FMA7365','FMA7364','FMA7363','FMA7362'],segments:['Superior','Basal medial','Basal anterior','Basal lateral','Basal posterior'],region:'Pulmón derecho, abajo y atrás',
        description:'Ocupa la parte inferior y posterior del pulmón derecho, por debajo de la fisura oblicua. Forma casi toda la cara posterior del pulmón y su base descansa sobre el diafragma.',
        function:'Participa en el intercambio de gases y acompaña de cerca el movimiento del diafragma en cada respiración.',related:['lobe-right-middle','lobe-right-upper','lobe-left-lower','right-lung']},
      {...lung,id:'lobe-left-upper',name:'Lóbulo superior izquierdo',short:'Superior izquierdo',latin:'Lobus superior pulmonis sinistri',color:'#4c8a58',apart:[.045,.055,.045],fma:['FMA7385','FMA7386','FMA7373','FMA7374','FMA7375'],segments:['Apical','Posterior','Anterior','Lingular superior','Lingular inferior'],region:'Pulmón izquierdo, arriba y por delante',
        description:'Ocupa la parte superior y anterior del pulmón izquierdo, por encima de la fisura oblicua. Su borde anterior forma la escotadura cardíaca, que da espacio al corazón, y debajo de ella se prolonga en la língula.',
        function:'Participa en el intercambio de gases. Recibe el aire por el bronquio lobular superior izquierdo, que también ventila la língula.',related:['lobe-left-lower','lobe-right-upper','lobe-right-middle','heart','left-lung']},
      {...lung,id:'lobe-left-lower',name:'Lóbulo inferior izquierdo',short:'Inferior izquierdo',latin:'Lobus inferior pulmonis sinistri',color:'#765ba3',apart:[.045,-.055,-.055],fma:['FMA7376','FMA7377','FMA7378','FMA7379','FMA7508'],segments:['Superior','Basal medial','Basal anterior','Basal lateral','Basal posterior'],region:'Pulmón izquierdo, abajo y atrás',
        description:'Ocupa la parte inferior y posterior del pulmón izquierdo, por debajo de la fisura oblicua, la única de este pulmón. Su base descansa sobre el diafragma.',
        function:'Participa en el intercambio de gases y acompaña de cerca el movimiento del diafragma en cada respiración.',related:['lobe-left-upper','lobe-right-lower','left-bronchus','left-lung']}
    ]
  }
};
export const specimenParts=Object.values(specimens).flatMap(s=>s.parts);
export const specimenFor=id=>Object.values(specimens).find(s=>s.from.includes(id))||null;
