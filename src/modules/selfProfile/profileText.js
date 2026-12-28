'use strict';

const {textSelfProfile}=require('./card');
const {decorateStaticLabel,DECORATION}=require('../../utils/communityStyle');

// Only this fixed label is converted to decorative characters. Names,
// usernames, private IDs, commands, dynamic role values and help text keep
// their native Unicode. Telegram entities carry actual formatting.
const STATUS_HEADING=decorateStaticLabel('ESTADO DE COMUNIDAD',DECORATION.smallCaps);
const HEADINGS=new Set(['MI PERFIL PERSONAL','FICHA DE ESTA COMUNIDAD',STATUS_HEADING,
  'MEMBRESÍA ACTUAL','VERIFICACIÓN DE COMUNIDAD']);
const LABELS=Object.freeze(['Nombre: ','Usuario: ','ID de Telegram: ','Rol en grupo: ',
  'Verificación: ','Estado: ','Rol general: ']);
const ITALIC_LINES=new Set(['Solo datos visibles y rol general de este grupo.',
  'Vista privada · Solo datos de tu cuenta de Telegram.',
  'No se consultó un grupo en esta ficha privada.']);

/**
 * Pure deterministic native entity formatting. JavaScript string length
 * and offsets use UTF-16 code units, as required by Telegram. No HTML or
 * Markdown parsing, and no decoration/normalization of the identity text.
 * Recompute from the exact hash-validated text when editing a message.
 */
function profileTextEntities(value){
  if(typeof value!=='string')return [];
  const result=[];
  const lines=value.split('\n');
  const own=lines[0]==='MI PERFIL PERSONAL';
  let offset=0;
  function add(type,start,length){if(length>0)result.push({type,offset:start,length});}
  for(const line of lines){
    if(HEADINGS.has(line))add('bold',offset,line.length);
    else if(ITALIC_LINES.has(line))add('italic',offset,line.length);
    else{
      const label=LABELS.find(prefix=>line.startsWith(prefix));
      if(label){
        // No entity on the visible name itself. The label alone is bold.
        add('bold',offset,label.length-1);
        const tail=line.slice(label.length);
        const tailOffset=offset+label.length;
        if(label==='Usuario: '){
          if(/^@[A-Za-z0-9_]{1,32}$/.test(tail))add('code',tailOffset,tail.length);
          else if(tail==='Sin nombre de usuario')add('italic',tailOffset,tail.length);
        }else if(label==='ID de Telegram: '){
          // This field is generated exclusively for the invoking private
          // account. No entity construction for a group numeric ID.
          if(own&&/^[1-9]\d{0,15}$/.test(tail))add('code',tailOffset,tail.length);
        }else if(['Rol en grupo: ','Verificación: ','Estado: ','Rol general: '].includes(label)){
          add('italic',tailOffset,tail.length);
        }
      }
    }
    // Newline occupies one UTF-16 code unit; last increment is harmless.
    offset+=line.length+1;
  }
  return result;
}

function profilePresentation(user,options){
  const lines=textSelfProfile(user,options).split('\n');
  const index=lines.findIndex(line=>line.startsWith('Rol en grupo: '));
  if(index!==-1)lines.splice(index,0,STATUS_HEADING);
  const text=lines.join('\n');
  return {text,entities:profileTextEntities(text)};
}

module.exports={profilePresentation,profileTextEntities,STATUS_HEADING};
