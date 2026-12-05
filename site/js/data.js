/* MADD-Q v7 · Base de conocimiento local (sin internet)
   Las probabilidades P(síntoma|falla) son pesos de partida del taller, NO estadísticas
   publicadas. El motor las ajusta con los casos que el técnico confirma. */
'use strict';

const DOMAINS = [
  { id: 'electrico',  label: 'Eléctrico automotriz', icon: '⚡' },
  { id: 'motores',    label: 'Motores eléctricos',   icon: '🌀' },
  { id: 'diesel',     label: 'Diésel / tracto',      icon: '🚛' },
  { id: 'maquinaria', label: 'Maquinaria pesada',    icon: '🏗️' },
  { id: 'automotriz', label: 'Automotriz gasolina',  icon: '🚗' }
];

/* Síntomas: id → etiqueta + palabras clave para reconocerlos en texto libre o dictado */
const SYMPTOMS = {
  // Eléctrico automotriz
  no_arranca_click:   { d: 'electrico', label: 'No da marcha / solo hace clic', kw: ['no da marcha','solo hace clic','solo hace click','hace clic','hace click','tic tic','no gira la marcha','no marcha'] },
  marcha_lenta:       { d: 'electrico', label: 'Marcha lenta / le cuesta arrancar', kw: ['marcha lenta','gira lento al arrancar','arranque lento','le cuesta arrancar','bateria debil','batería débil','marcha pesada'] },
  descarga_reposo:    { d: 'electrico', label: 'Se descarga estando parado', kw: ['se descarga','amanece sin bateria','amanece descargad','se baja la bateria','consumo parasito','consumo parásito','se queda sin bateria'] },
  luz_bateria:        { d: 'electrico', label: 'Testigo de batería/carga encendido', kw: ['testigo de bateria','luz de bateria','foco de bateria','luz de carga','testigo de carga','foquito de bateria'] },
  luces_bajan:        { d: 'electrico', label: 'Luces bajan o parpadean', kw: ['luces bajan','luces parpadean','luces tenues','bajan las luces','parpadean','focos bajan'] },
  sobrecarga_v:       { d: 'electrico', label: 'Sobrecarga (batería hierve / voltaje alto)', kw: ['sobrecarga','hierve la bateria','huele a azufre','bateria hinchada','voltaje alto','revienta focos','se funden los focos'] },
  bornes_sulfatados:  { d: 'electrico', label: 'Bornes sulfatados / corroídos', kw: ['sulfatad','sulfato','corrosion','corrosión','borne','terminal verde','terminales flojas'] },
  cable_caliente:     { d: 'electrico', label: 'Cable caliente / olor a quemado', kw: ['cable caliente','se calienta el cable','olor a quemado','derrite','se derritio','huele a quemado'] },
  ruido_alternador:   { d: 'electrico', label: 'Chillido de banda / ruido en alternador', kw: ['chilla','rechina','banda','ruido en alternador','zumbido alternador','chillido'] },
  fusible_quema:      { d: 'electrico', label: 'Se quema fusible repetidamente', kw: ['se quema el fusible','se quema fusible','fusible quemado','se funde el fusible','truena el fusible','corto'] },

  // Motores eléctricos
  zumba_no_arranca:   { d: 'motores', label: 'Zumba y no arranca', kw: ['zumba y no arranca','zumba','no arranca el motor','se queda zumbando','no arranca y zumba'] },
  motor_calienta:     { d: 'motores', label: 'Motor se calienta / olor a barniz', kw: ['se calienta','calienta mucho','muy caliente','olor a barniz','sobrecalienta'] },
  disparo_termico:    { d: 'motores', label: 'Dispara térmico / protección', kw: ['se bota','dispara el termico','dispara el térmico','brinca la proteccion','se dispara','bota la pastilla','brinca el termico','bota el breaker'] },
  vibracion:          { d: 'motores', label: 'Vibración excesiva', kw: ['vibra','vibracion','vibración','tiembla'] },
  ruido_rodamiento:   { d: 'motores', label: 'Ruido de baleros / rodamientos', kw: ['balero','rodamiento','chirrido','rumbido','ruido metalico','ruido metálico','truena al girar'] },
  corriente_desbal:   { d: 'motores', label: 'Corriente desbalanceada entre fases', kw: ['corriente desbalanceada','una fase consume mas','amperaje disparejo','fases disparejas','desbalance de corriente'] },
  falta_fase:         { d: 'motores', label: 'Falta una fase / trabaja en dos fases', kw: ['falta una fase','fase caida','fase caída','se fue una fase','en dos fases','perdio una fase'] },
  da_toques:          { d: 'motores', label: 'Da toques / fuga a tierra', kw: ['da toques','da descarga','carcasa energizada','fuga a tierra','brinca el diferencial','da toque'] },
  gira_lento:         { d: 'motores', label: 'Gira lento / se frena con carga', kw: ['gira lento','pierde velocidad','no levanta revoluciones','se frena con carga','no agarra velocidad'] },
  humedad:            { d: 'motores', label: 'Estuvo expuesto a agua / humedad', kw: ['se mojo','se mojó','humedad','se inundo','se inundó','le cayo agua','le cayó agua'] },

  // Diésel / tracto
  perdida_potencia:   { d: 'diesel', label: 'Pérdida de potencia', kw: ['perdio potencia','perdió potencia','sin potencia','sin fuerza','no jala','no tiene fuerza','perdida de potencia'] },
  humo_negro:         { d: 'diesel', label: 'Humo negro', kw: ['humo negro'] },
  humo_blanco:        { d: 'diesel', label: 'Humo blanco persistente', kw: ['humo blanco','vapor blanco'] },
  humo_azul:          { d: 'diesel', label: 'Humo azul / consume aceite', kw: ['humo azul','quema aceite','consume aceite','gasta aceite'] },
  derate:             { d: 'diesel', label: 'Entra en derate / modo protección', kw: ['derate','modo proteccion','modo protección','se limita','limita la potencia'] },
  silbido_aire:       { d: 'diesel', label: 'Silbido de fuga de aire', kw: ['silbido','chifla','fuga de aire','se escucha aire'] },
  boost_bajo:         { d: 'diesel', label: 'No sube boost / turbo bajo', kw: ['no sube boost','boost bajo','poco boost','turbo no carga','baja presion de turbo'] },
  dificil_caliente:   { d: 'diesel', label: 'Tarda en arrancar en caliente', kw: ['tarda en prender caliente','no prende caliente','no arranca en caliente','tarda mucho en prender cuando esta caliente','en caliente no arranca'] },
  presion_riel_baja:  { d: 'diesel', label: 'Baja presión de riel', kw: ['presion en el riel','presión en el riel','presion de riel','riel bajo','pierde presion en el riel'] },
  cascabeleo:         { d: 'diesel', label: 'Cascabeleo / golpeteo', kw: ['cascabelea','cascabeleo','golpeteo','tamborea'] },
  sobrecalentamiento: { d: 'diesel', label: 'Sobrecalentamiento / pierde anticongelante', kw: ['se calienta el motor','sobrecalienta','pierde anticongelante','pierde refrigerante','burbujea el radiador','tira agua'] },
  alto_consumo:       { d: 'diesel', label: 'Alto consumo de combustible', kw: ['gasta mucho','alto consumo','consume mucho diesel','consume mucha gasolina','gasta mucha gasolina'] },

  // Maquinaria
  hid_lento:          { d: 'maquinaria', label: 'Hidráulico lento / sin fuerza', kw: ['fuerza hidraulica','fuerza hidráulica','se mueve lenta','hidraulico lento','hidráulico lento','sin fuerza en el boom','brazo lento','boom lento'] },
  aceite_calienta:    { d: 'maquinaria', label: 'Aceite hidráulico se calienta', kw: ['aceite se calienta','aceite hidraulico se calienta','aceite hidráulico se calienta','se calienta el aceite'] },
  bomba_cavita:       { d: 'maquinaria', label: 'Bomba zumba / cavita', kw: ['cavita','bomba zumba','bomba hace ruido','espuma en el aceite','aceite espumoso'] },
  cilindro_cae:       { d: 'maquinaria', label: 'Cilindro se cae / se regresa', kw: ['se cae el brazo','se baja solo','se regresa el cilindro','cilindro se cae','no sostiene la carga','cilindros tiemblan'] },
  trans_patina_maq:   { d: 'maquinaria', label: 'Transmisión patina / no empuja', kw: ['no empuja','patina la transmision','patina la transmisión','cae la presion de embragues','powershift'] },

  // Automotriz gasolina
  ralenti_inestable:  { d: 'automotriz', label: 'Ralentí inestable / se quiere apagar', kw: ['inestable','se quiere apagar','ralenti','marcha minima','marcha mínima','se apaga en alto'] },
  check_engine:       { d: 'automotriz', label: 'Check engine encendido', kw: ['check engine','luz de motor','testigo de motor','checar motor'] },
  jaloneo:            { d: 'automotriz', label: 'Jaloneo / falla al acelerar', kw: ['jalonea','jaloneo','titubea','tironea','falla al acelerar','se ahoga'] },
  trans_golpea:       { d: 'automotriz', label: 'Transmisión golpea al cambiar', kw: ['golpea','golpe al meter','pega duro'] },
  trans_patina:       { d: 'automotriz', label: 'Transmisión patina entre cambios', kw: ['patina','se resbala','se embala entre cambios'] },
  no_arranca_caliente_auto: { d: 'automotriz', label: 'No arranca en caliente', kw: ['en caliente no arranca','no arranca en caliente','no prende en caliente'] },
  consumo_auto:       { d: 'automotriz', label: 'Alto consumo de gasolina', kw: ['gasta mucha gasolina','consume mucha gasolina','alto consumo'] }
};

/* Fallas: s = P(síntoma | falla) de partida (0–1). prueba/accion = conocimiento de taller. */
const FAULTS = [
  // ---------- Eléctrico automotriz ----------
  { id:'BAT_DESCARGADA', d:'electrico', sub:'Batería', name:'Batería descargada, sulfatada o con celda dañada',
    s:{ marcha_lenta:.85, no_arranca_click:.6, bornes_sulfatados:.3, descarga_reposo:.3, luces_bajan:.3 },
    prueba:'Voltaje en reposo (≥2 h sin cargar) y prueba de carga a ½ CCA por 15 s. Use la calculadora de batería.',
    accion:'Recargar y repetir prueba; si no recupera o falla la prueba de carga dos veces, reemplazar.' },
  { id:'ALT_REG_DIODO', d:'electrico', sub:'Sistema de carga', name:'Alternador: regulador o puente de diodos',
    s:{ luz_bateria:.85, luces_bajan:.6, sobrecarga_v:.5, descarga_reposo:.3, ruido_alternador:.3, marcha_lenta:.4 },
    prueba:'Voltaje de carga a ~2000 rpm con y sin consumidores; rizado CA con multímetro u osciloscopio.',
    accion:'Reparar regulador/diodos o reemplazar alternador; verificar cable B+ y tierra del alternador.' },
  { id:'BANDA_TENSOR', d:'electrico', sub:'Sistema de carga', name:'Banda o tensor patinando',
    s:{ ruido_alternador:.9, luz_bateria:.5, luces_bajan:.3 },
    prueba:'Inspección visual de banda (grietas, vidriado), tensión y rodamiento del tensor/poleas.',
    accion:'Reemplazar banda y/o tensor; revisar alineación de poleas.' },
  { id:'MARCHA_SOLENOIDE', d:'electrico', sub:'Arranque', name:'Motor de arranque, solenoide o bendix',
    s:{ no_arranca_click:.85, marcha_lenta:.5 },
    prueba:'Voltaje en terminal 50 (señal) y 30 (B+) al dar marcha; consumo de corriente de arranque.',
    accion:'Reparar (carbones, bujes, contactos del solenoide) o reemplazar marcha.' },
  { id:'CAIDA_TENSION', d:'electrico', sub:'Cableado / tierras', name:'Caída de tensión: tierras o bornes flojos/corroídos',
    s:{ no_arranca_click:.6, marcha_lenta:.6, bornes_sulfatados:.7, luces_bajan:.5, cable_caliente:.5, luz_bateria:.3 },
    prueba:'Prueba de caída de tensión con carga (dando marcha) en lado positivo y lado negativo por separado.',
    accion:'Limpiar y apretar bornes, rehacer tierras motor-chasis-batería, reemplazar cable dañado.' },
  { id:'CONSUMO_PARASITO', d:'electrico', sub:'Cableado / tierras', name:'Consumo parásito (algo queda encendido)',
    s:{ descarga_reposo:.95, no_arranca_click:.4, marcha_lenta:.5 },
    prueba:'Amperímetro en serie en negativo, esperar que duerman los módulos y quitar fusibles uno por uno.',
    accion:'Aislar el circuito que consume (módulo, relevador pegado, accesorio mal instalado) y corregir.' },
  { id:'CORTO_ARNES', d:'electrico', sub:'Cableado / tierras', name:'Corto en arnés (roce o aislamiento dañado)',
    s:{ fusible_quema:.95, cable_caliente:.5, descarga_reposo:.2 },
    prueba:'Con fusible retirado, medir continuidad del circuito a tierra; usar lámpara de prueba en lugar del fusible y mover el arnés.',
    accion:'Localizar el roce, reparar el aislamiento o tramo de cable y proteger con funda.' },

  // ---------- Motores eléctricos ----------
  { id:'FALTA_FASE', d:'motores', sub:'Alimentación', name:'Pérdida de una fase (monofaseo)',
    s:{ falta_fase:.95, zumba_no_arranca:.8, disparo_termico:.7, motor_calienta:.6, corriente_desbal:.7 },
    prueba:'Medir voltaje entre las 3 fases en el arrancador y en bornes del motor; revisar fusibles y contactos.',
    accion:'Reponer fusible/contacto dañado; instalar o ajustar relevador de falla de fase.' },
  { id:'DESBALANCE_V', d:'motores', sub:'Alimentación', name:'Desbalance de voltaje de la alimentación',
    s:{ corriente_desbal:.85, motor_calienta:.7, disparo_termico:.5, vibracion:.2 },
    prueba:'Medir V entre fases y calcular desbalance NEMA (calculadora trifásica).',
    accion:'Balancear cargas monofásicas, revisar conexiones y transformador; si >1% aplicar reducción de carga.' },
  { id:'AISLAMIENTO', d:'motores', sub:'Devanado', name:'Aislamiento del devanado degradado o a tierra',
    s:{ da_toques:.85, humedad:.5, disparo_termico:.5, motor_calienta:.3 },
    prueba:'Megger 1 y 10 min (resistencia de aislamiento e índice de polarización, calculadora IEEE 43).',
    accion:'Secar en horno si hay humedad y repetir; si no recupera, rebobinar o barnizar.' },
  { id:'CORTO_ESPIRAS', d:'motores', sub:'Devanado', name:'Corto entre espiras o entre fases',
    s:{ motor_calienta:.8, corriente_desbal:.7, disparo_termico:.7, zumba_no_arranca:.3, gira_lento:.3 },
    prueba:'Resistencia óhmica por fase con micro-ohmímetro y prueba de impulso si se cuenta con ella.',
    accion:'Rebobinado del estator.' },
  { id:'RODAMIENTOS', d:'motores', sub:'Mecánica', name:'Rodamientos dañados o sin lubricación',
    s:{ ruido_rodamiento:.9, vibracion:.7, motor_calienta:.4, zumba_no_arranca:.2 },
    prueba:'Girar flecha a mano (juego, aspereza), estetoscopio, temperatura en tapas.',
    accion:'Reemplazar baleros con el número correcto; revisar asientos y ajuste en tapas.' },
  { id:'SOBRECARGA_MEC', d:'motores', sub:'Mecánica', name:'Sobrecarga mecánica o carga trabada',
    s:{ disparo_termico:.7, motor_calienta:.7, gira_lento:.8, zumba_no_arranca:.4 },
    prueba:'Medir corriente contra placa; desacoplar y comparar corriente en vacío.',
    accion:'Corregir la carga (bomba, reductor, banda) o dimensionar motor adecuado.' },
  { id:'CAPACITOR', d:'motores', sub:'Arranque monofásico', name:'Capacitor o switch centrífugo (monofásico)',
    s:{ zumba_no_arranca:.9, gira_lento:.5, motor_calienta:.4, disparo_termico:.3 },
    prueba:'Medir capacitancia (µF) contra la etiqueta; revisar contactos del switch centrífugo.',
    accion:'Reemplazar capacitor por uno de igual µF y voltaje; limpiar o cambiar switch.' },
  { id:'DESALINEACION', d:'motores', sub:'Mecánica', name:'Desalineación o desbalance mecánico',
    s:{ vibracion:.9, ruido_rodamiento:.5, motor_calienta:.2 },
    prueba:'Alineación con regla o indicador de carátula; vibración desacoplado vs acoplado.',
    accion:'Alinear acoplamiento, revisar base y pata coja; balancear rotor/polea.' },

  // ---------- Diésel / tracto ----------
  { id:'EGR_ATASCADA', d:'diesel', sub:'Admisión / Turbo', name:'Válvula EGR atascada o enfriador EGR tapado',
    s:{ perdida_potencia:.8, humo_negro:.85, derate:.4 },
    prueba:'Comandar EGR con escáner y verificar posición real; inspeccionar carbonización.',
    accion:'Limpiar o reemplazar válvula EGR; revisar enfriador EGR.' },
  { id:'FUGA_CAC', d:'diesel', sub:'Admisión / Turbo', name:'Fuga en enfriador de aire (CAC) o mangueras de boost',
    s:{ boost_bajo:.9, silbido_aire:.85, perdida_potencia:.8, humo_negro:.6, derate:.5 },
    prueba:'Prueba de presión del CAC con tapones y manómetro; revisar abrazaderas y botas.',
    accion:'Reemplazar botas/abrazaderas o reparar el CAC.' },
  { id:'VGT_ACTUADOR', d:'diesel', sub:'Admisión / Turbo', name:'Actuador VGT o geometría variable carbonizada',
    s:{ boost_bajo:.85, perdida_potencia:.8, derate:.7, humo_negro:.4 },
    prueba:'Prueba de barrido del actuador con escáner; revisar movimiento del mecanismo.',
    accion:'Limpiar mecanismo, recalibrar o reemplazar actuador.' },
  { id:'RIEL_FUGA', d:'diesel', sub:'Inyección', name:'Fuga interna en riel común / retorno de inyectores',
    s:{ dificil_caliente:.8, presion_riel_baja:.9, cascabeleo:.4, perdida_potencia:.5 },
    prueba:'Medir retorno de inyectores y prueba de caída de presión del riel según manual.',
    accion:'Reemplazar inyectores con retorno excesivo o válvula limitadora del riel.' },
  { id:'RESTRICCION_COMB', d:'diesel', sub:'Inyección', name:'Restricción de combustible (filtros/succión/aire en línea)',
    s:{ perdida_potencia:.8, presion_riel_baja:.6, derate:.3, dificil_caliente:.3 },
    prueba:'Vacuómetro en succión y manómetro de baja presión; manguera transparente para ver burbujas.',
    accion:'Cambiar filtros, purgar sistema, revisar coladera del tanque y líneas.' },
  { id:'INYECTOR_DESG', d:'diesel', sub:'Inyección', name:'Inyector desgastado o goteando',
    s:{ humo_negro:.6, humo_blanco:.4, alto_consumo:.7, cascabeleo:.6 },
    prueba:'Prueba de contribución de cilindros con escáner; banco de inyectores.',
    accion:'Reemplazar o reacondicionar inyector(es) y codificarlos en la ECM.' },
  { id:'JUNTA_CABEZA', d:'diesel', sub:'Mecánica base', name:'Junta de cabeza o refrigerante entrando a combustión',
    s:{ humo_blanco:.85, sobrecalentamiento:.8 },
    prueba:'Prueba de presión del sistema de enfriamiento y prueba química de CO₂ en el radiador.',
    accion:'Reparar cabeza (rectificar, junta nueva) o cambiar enfriador de aceite/EGR si es la fuente.' },
  { id:'ANILLOS_SELLOS', d:'diesel', sub:'Mecánica base', name:'Anillos, guías de válvula o sellos del turbo (consumo de aceite)',
    s:{ humo_azul:.9, perdida_potencia:.3 },
    prueba:'Prueba de compresión o fuga de cilindros; revisar aceite en admisión y juego del turbo.',
    accion:'Reparar turbo o hacer reparación de motor según hallazgo.' },

  // ---------- Maquinaria ----------
  { id:'VALV_ALIVIO', d:'maquinaria', sub:'Hidráulica', name:'Válvula de alivio principal desajustada o pegada',
    s:{ hid_lento:.9, aceite_calienta:.8 },
    prueba:'Manómetro en puerto de prueba; comparar presión de alivio contra especificación.',
    accion:'Desmontar, limpiar y calibrar válvula de alivio; reemplazar cartucho si está dañado.' },
  { id:'CAVITACION', d:'maquinaria', sub:'Hidráulica', name:'Cavitación por succión restringida o aire',
    s:{ bomba_cavita:.95, hid_lento:.6, cilindro_cae:.3 },
    prueba:'Revisar nivel, coladera de succión, mangueras de succión y vacío en entrada de bomba.',
    accion:'Limpiar coladera, cambiar manguera colapsada, corregir nivel y viscosidad del aceite.' },
  { id:'SELLOS_CILINDRO', d:'maquinaria', sub:'Hidráulica', name:'Sellos de pistón del cilindro en bypass',
    s:{ cilindro_cae:.9, hid_lento:.5 },
    prueba:'Prueba de fuga interna del cilindro (extender a tope y revisar retorno por el puerto opuesto).',
    accion:'Reempaquetar cilindro; revisar rayaduras en camisa y vástago.' },
  { id:'ENFRIADOR_HID', d:'maquinaria', sub:'Hidráulica', name:'Enfriador o filtro hidráulico tapado',
    s:{ aceite_calienta:.9, hid_lento:.3 },
    prueba:'Temperatura entrada/salida del enfriador, indicador de restricción del filtro.',
    accion:'Limpiar panal del enfriador, cambiar filtros, revisar ventilador y su accionamiento.' },
  { id:'DISCOS_POWERSHIFT', d:'maquinaria', sub:'Transmisión', name:'Discos de embrague powershift desgastados',
    s:{ trans_patina_maq:.95 },
    prueba:'Presiones de embragues por velocidad en puertos de prueba; prueba de stall.',
    accion:'Reparar paquete de embragues y sellos de pistón; cambiar aceite y filtro.' },

  // ---------- Automotriz gasolina ----------
  { id:'FUGA_VACIO_MAF', d:'automotriz', sub:'Admisión', name:'Fuga de vacío o sensor MAF sucio',
    s:{ ralenti_inestable:.85, check_engine:.6, jaloneo:.5, consumo_auto:.3 },
    prueba:'Ajustes de combustible (STFT/LTFT) con escáner y prueba de humo en admisión.',
    accion:'Corregir fuga (mangueras, juntas, PCV); limpiar MAF con limpiador específico.' },
  { id:'ENCENDIDO', d:'automotriz', sub:'Encendido', name:'Bujías, bobinas o cables de encendido',
    s:{ jaloneo:.85, ralenti_inestable:.6, check_engine:.7, consumo_auto:.4 },
    prueba:'Contador de fallas de encendido por cilindro con escáner; intercambiar bobina y ver si la falla se mueve.',
    accion:'Reemplazar bujías/bobinas dañadas; revisar fugas de aceite en pozos de bujía.' },
  { id:'HPOP_ICP', d:'automotriz', sub:'Diésel ligero', name:'Fuga en sistema de alta presión de aceite (HPOP/ICP, Power Stroke)',
    s:{ no_arranca_caliente_auto:.9 },
    prueba:'Monitorear ICP e IPR con escáner al dar marcha en caliente; prueba de fuga con aire.',
    accion:'Reemplazar sellos/juntas del sistema de alta presión, válvula IPR o bomba HPOP según hallazgo.' },
  { id:'CUERPO_VALVULAS', d:'automotriz', sub:'Transmisión', name:'Cuerpo de válvulas / solenoides de transmisión',
    s:{ trans_golpea:.85, trans_patina:.8, check_engine:.3 },
    prueba:'Presión de línea con manómetro; comandar solenoides con escáner; revisar nivel y estado del aceite.',
    accion:'Reemplazar solenoides o cuerpo de válvulas; cambiar aceite y filtro; reaprendizaje.' }
];

/* Pruebas por dominio: si la prueba sale OK, descarta las fallas listadas. Si sale con falla, las favorece. */
const TESTS = {
  electrico: [
    { id:'T_BAT', label:'Batería ≥12.45 V en reposo y pasa prueba de carga', faults:['BAT_DESCARGADA'] },
    { id:'T_CARGA', label:'Voltaje de carga en rango con consumidores', faults:['ALT_REG_DIODO'] },
    { id:'T_BANDA', label:'Banda y tensor en buen estado', faults:['BANDA_TENSOR'] },
    { id:'T_CAIDA', label:'Caída de tensión en arranque dentro de especificación', faults:['CAIDA_TENSION'] },
    { id:'T_PARAS', label:'Consumo en reposo dentro de especificación', faults:['CONSUMO_PARASITO'] },
    { id:'T_MARCHA', label:'Marcha probada en banco OK', faults:['MARCHA_SOLENOIDE'] },
    { id:'T_ARNES', label:'Circuito sin corto a tierra (fusible retirado)', faults:['CORTO_ARNES'] }
  ],
  motores: [
    { id:'M_FASES', label:'3 fases presentes y desbalance de voltaje ≤1%', faults:['FALTA_FASE','DESBALANCE_V'] },
    { id:'M_MEGGER', label:'Megger ≥ mínimo IEEE 43 e IP aceptable', faults:['AISLAMIENTO'] },
    { id:'M_RES', label:'Resistencia por fase equilibrada', faults:['CORTO_ESPIRAS'] },
    { id:'M_FLECHA', label:'Flecha gira libre, sin juego ni aspereza', faults:['RODAMIENTOS'] },
    { id:'M_CARGA', label:'Carga acoplada gira libre a mano', faults:['SOBRECARGA_MEC'] },
    { id:'M_CAP', label:'Capacitor dentro de µF de etiqueta', faults:['CAPACITOR'] },
    { id:'M_ALIN', label:'Alineación verificada', faults:['DESALINEACION'] }
  ],
  diesel: [
    { id:'D_EGR', label:'EGR responde al comando y está limpia', faults:['EGR_ATASCADA'] },
    { id:'D_CAC', label:'CAC y mangueras pasan prueba de presión', faults:['FUGA_CAC'] },
    { id:'D_VGT', label:'Actuador VGT hace barrido completo', faults:['VGT_ACTUADOR'] },
    { id:'D_RET', label:'Retorno de inyectores y caída de riel en especificación', faults:['RIEL_FUGA','INYECTOR_DESG'] },
    { id:'D_BAJA', label:'Baja presión y succión de combustible OK', faults:['RESTRICCION_COMB'] },
    { id:'D_ENFR', label:'Sistema de enfriamiento sostiene presión, sin CO₂', faults:['JUNTA_CABEZA'] },
    { id:'D_COMP', label:'Compresión / fuga de cilindros OK y turbo sin juego', faults:['ANILLOS_SELLOS'] }
  ],
  maquinaria: [
    { id:'H_ALIVIO', label:'Presión de alivio en especificación', faults:['VALV_ALIVIO'] },
    { id:'H_SUCC', label:'Nivel, coladera y succión OK (sin aire)', faults:['CAVITACION'] },
    { id:'H_CIL', label:'Cilindro sin fuga interna', faults:['SELLOS_CILINDRO'] },
    { id:'H_ENFR', label:'Enfriador y filtro limpios', faults:['ENFRIADOR_HID'] },
    { id:'H_EMBR', label:'Presión de embragues en especificación', faults:['DISCOS_POWERSHIFT'] }
  ],
  automotriz: [
    { id:'A_HUMO', label:'Prueba de humo sin fugas y MAF limpio', faults:['FUGA_VACIO_MAF'] },
    { id:'A_ENC', label:'Sin fallas de encendido registradas', faults:['ENCENDIDO'] },
    { id:'A_ICP', label:'Presión ICP estable en caliente', faults:['HPOP_ICP'] },
    { id:'A_LINEA', label:'Presión de línea de transmisión OK', faults:['CUERPO_VALVULAS'] }
  ]
};

const EXAMPLES = {
  electrico: ['Amanece sin batería, la luz de batería se prende y las luces bajan en marcha mínima', 'Solo hace clic y no da marcha, los bornes están sulfatados'],
  motores: ['El motor trifásico zumba y no arranca, dispara el térmico', 'Se calienta mucho y la corriente está desbalanceada entre fases'],
  diesel: ['Perdió potencia en subida, avienta humo negro y no sube boost, se escucha silbido', 'Tarda mucho en prender cuando está caliente y pierde presión en el riel'],
  maquinaria: ['La excavadora perdió fuerza hidráulica, el brazo lento y el aceite se calienta', 'La bomba zumba y cavita, el aceite sale espumoso'],
  automotriz: ['Tiene ralentí inestable, check engine encendido y jalonea al acelerar', 'La transmisión golpea al meter reversa y patina entre cambios']
};

/* OBD-II genéricos (SAE J2012). Descripciones generales; el fabricante puede precisar. */
const DTC = {
  P0087:'Presión del riel/sistema de combustible demasiado baja', P0088:'Presión del riel/sistema de combustible demasiado alta',
  P0093:'Fuga grande detectada en sistema de combustible',
  P0100:'Circuito del sensor MAF (flujo de masa de aire)', P0101:'Sensor MAF: rango/desempeño', P0102:'Sensor MAF: entrada baja', P0103:'Sensor MAF: entrada alta',
  P0106:'Sensor MAP/presión barométrica: rango/desempeño', P0107:'Sensor MAP: entrada baja', P0108:'Sensor MAP: entrada alta',
  P0110:'Circuito del sensor de temperatura de aire de admisión (IAT)', P0112:'Sensor IAT: entrada baja', P0113:'Sensor IAT: entrada alta',
  P0115:'Circuito del sensor de temperatura de refrigerante (ECT)', P0116:'Sensor ECT: rango/desempeño', P0117:'Sensor ECT: entrada baja', P0118:'Sensor ECT: entrada alta',
  P0120:'Circuito del sensor de posición de acelerador (TPS) A', P0121:'TPS A: rango/desempeño', P0122:'TPS A: entrada baja', P0123:'TPS A: entrada alta',
  P0128:'Termostato: refrigerante por debajo de la temperatura de regulación',
  P0130:'Circuito sensor O2 (banco 1, sensor 1)', P0131:'Sensor O2 B1S1: voltaje bajo', P0132:'Sensor O2 B1S1: voltaje alto', P0133:'Sensor O2 B1S1: respuesta lenta', P0134:'Sensor O2 B1S1: sin actividad',
  P0135:'Circuito del calefactor del sensor O2 B1S1', P0141:'Circuito del calefactor del sensor O2 B1S2',
  P0171:'Sistema demasiado pobre (banco 1)', P0172:'Sistema demasiado rico (banco 1)', P0174:'Sistema demasiado pobre (banco 2)', P0175:'Sistema demasiado rico (banco 2)',
  P0191:'Sensor de presión del riel de combustible: rango/desempeño',
  P0200:'Circuito de inyectores', P0201:'Circuito del inyector, cilindro 1', P0202:'Circuito del inyector, cilindro 2', P0203:'Circuito del inyector, cilindro 3', P0204:'Circuito del inyector, cilindro 4',
  P0205:'Circuito del inyector, cilindro 5', P0206:'Circuito del inyector, cilindro 6', P0207:'Circuito del inyector, cilindro 7', P0208:'Circuito del inyector, cilindro 8',
  P0217:'Condición de sobretemperatura del motor', P0219:'Condición de sobrevelocidad del motor', P0234:'Condición de sobrealimentación (overboost) del turbo/supercargador',
  P0299:'Baja alimentación (underboost) del turbo/supercargador',
  P0300:'Falla de encendido aleatoria/múltiple detectada', P0301:'Falla de encendido, cilindro 1', P0302:'Falla de encendido, cilindro 2', P0303:'Falla de encendido, cilindro 3', P0304:'Falla de encendido, cilindro 4',
  P0305:'Falla de encendido, cilindro 5', P0306:'Falla de encendido, cilindro 6', P0307:'Falla de encendido, cilindro 7', P0308:'Falla de encendido, cilindro 8',
  P0325:'Circuito del sensor de detonación 1 (banco 1)', P0335:'Circuito del sensor de posición de cigüeñal (CKP) A', P0340:'Circuito del sensor de posición de árbol de levas (CMP) A, banco 1',
  P0380:'Circuito de bujía incandescente/calentador A', P0401:'Flujo insuficiente de EGR', P0402:'Flujo excesivo de EGR', P0404:'Circuito EGR: rango/desempeño',
  P0420:'Eficiencia del catalizador por debajo del umbral (banco 1)', P0430:'Eficiencia del catalizador por debajo del umbral (banco 2)',
  P0440:'Sistema de control de emisiones evaporativas (EVAP)', P0441:'EVAP: flujo de purga incorrecto', P0442:'EVAP: fuga pequeña detectada', P0446:'EVAP: circuito de control de ventilación',
  P0455:'EVAP: fuga grande detectada', P0456:'EVAP: fuga muy pequeña detectada', P0480:'Circuito de control del ventilador de enfriamiento 1',
  P0500:'Sensor de velocidad del vehículo (VSS) A', P0505:'Sistema de control de marcha mínima (IAC)', P0506:'Marcha mínima: RPM más bajas de lo esperado', P0507:'Marcha mínima: RPM más altas de lo esperado',
  P0562:'Voltaje del sistema bajo', P0563:'Voltaje del sistema alto', P0600:'Enlace de comunicación serial',
  P0601:'Módulo de control: error de suma de verificación de memoria', P0606:'Procesador del módulo de control', P0620:'Circuito de control del generador (alternador)',
  P0670:'Circuito de control del módulo de bujías incandescentes',
  P0700:'Sistema de control de transmisión (TCM solicita encender MIL)', P0705:'Circuito del sensor de rango de transmisión (PRNDL)', P0715:'Circuito del sensor de velocidad de entrada/turbina A',
  P0720:'Circuito del sensor de velocidad de salida', P0730:'Relación de cambio incorrecta', P0740:'Circuito del embrague del convertidor de torque (TCC)', P0741:'TCC: desempeño o pegado en apagado',
  P0750:'Solenoide de cambios A', P0755:'Solenoide de cambios B', P0760:'Solenoide de cambios C',
  P2002:'Eficiencia del filtro de partículas diésel (DPF) por debajo del umbral (banco 1)', P2463:'DPF: acumulación de hollín',
  P20EE:'Eficiencia del catalizador SCR NOx por debajo del umbral (banco 1)',
  U0100:'Pérdida de comunicación con ECM/PCM A', U0101:'Pérdida de comunicación con TCM', U0121:'Pérdida de comunicación con módulo ABS', U0155:'Pérdida de comunicación con tablero (IPC)'
};

const DTC_SYSTEM = { P:'Tren motriz (motor y transmisión)', C:'Chasis (frenos, suspensión, dirección)', B:'Carrocería (confort, bolsas de aire)', U:'Red / comunicación entre módulos' };
const DTC_P_SUB = {
  '0':'Medición de combustible y aire, control auxiliar de emisiones', '1':'Medición de combustible y aire', '2':'Medición de combustible y aire (circuito de inyectores)',
  '3':'Sistema de encendido o fallas de encendido', '4':'Controles auxiliares de emisiones', '5':'Velocidad del vehículo, marcha mínima y entradas auxiliares',
  '6':'Computadora y salidas auxiliares', '7':'Transmisión', '8':'Transmisión', '9':'Transmisión', 'A':'Propulsión híbrida', 'B':'Propulsión híbrida', 'C':'Propulsión híbrida'
};

/* SAE J1939: Modo de falla (FMI) — tractos y maquinaria */
const FMI = [
  'Datos válidos pero por encima del rango normal (más severo)', 'Datos válidos pero por debajo del rango normal (más severo)', 'Datos erráticos, intermitentes o incorrectos',
  'Voltaje por encima de lo normal o en corto a fuente alta', 'Voltaje por debajo de lo normal o en corto a fuente baja', 'Corriente por debajo de lo normal o circuito abierto',
  'Corriente por encima de lo normal o circuito a tierra', 'Sistema mecánico no responde o fuera de ajuste', 'Frecuencia, ancho de pulso o periodo anormal',
  'Tasa de actualización anormal', 'Tasa de cambio anormal', 'Causa raíz no conocida', 'Dispositivo o componente inteligente defectuoso', 'Fuera de calibración',
  'Instrucciones especiales', 'Datos válidos pero por encima del rango normal (menos severo)', 'Datos válidos pero por encima del rango normal (moderadamente severo)',
  'Datos válidos pero por debajo del rango normal (menos severo)', 'Datos válidos pero por debajo del rango normal (moderadamente severo)', 'Error en datos de red recibidos',
  'Datos desviados hacia arriba', 'Datos desviados hacia abajo'
];

/* Calibres AWG → mm² (cobre) */
const AWG = [['4/0',107.2],['3/0',85.0],['2/0',67.4],['1/0',53.5],['1',42.4],['2',33.6],['4',21.2],['6',13.3],['8',8.37],['10',5.26],['12',3.31],['14',2.08],['16',1.31],['18',0.823],['20',0.519]];
