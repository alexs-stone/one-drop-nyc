// Use the same rounded, same-minute model values as the scene comparison.
// No result is inferred from chat, the displayed cell or an earlier turn.
export function cellReport(result,zh=false){
 const change=result?.selectedChange;
 if(result?.ok!==true||!change)return '';
 const {cell,time,beforeCm,referenceCm,afterCm,deltaFromReferenceCm}=change;
 const drain=result.settings?.drain;
 if(!Number.isInteger(cell)||cell<1||cell>94||cell!==result.cell||
    typeof time!=='string'||!/^\d\d:[0-5]\d$/.test(time)||time<'08:30'||time>'13:30'||time!==result.time||
    !Number.isInteger(drain)||drain<0||drain>150||drain%5||
    ![beforeCm,referenceCm,afterCm].every(n=>Number.isFinite(n)&&n>=0)||
    deltaFromReferenceCm!==Number((afterCm-referenceCm).toFixed(1)))return '';
 const cm=n=>n.toFixed(1)+' cm';
 const delta=(deltaFromReferenceCm>0?'+':'')+cm(deltaFromReferenceCm||0);
 const storm=change.matchesReferenceExceptDrain===true;
 const label=storm?(zh?'暴雨排水率 '+drain+'%':'storm at '+drain+'% drainage'):(zh?'新情景':'new scenario');
 return zh
  ? '模型试算 · '+cell+' 号格 · '+time+' EDT\n原设置 '+cm(beforeCm)+' · 暴雨基准（排水率 65%）'+cm(referenceCm)+' · '+label+' '+cm(afterCm)+'（相对暴雨基准 '+delta+'）'
  : 'Model only · Cell '+cell+' · '+time+' EDT\nPrevious settings '+cm(beforeCm)+' · storm at 65% drainage '+cm(referenceCm)+' · '+label+' '+cm(afterCm)+' ('+delta+' vs storm baseline)';
}

// One chat engine per investigator page. Only its registered local actions
// can provide a comparison. A manual change or a read never creates one.
export function cellReports(){
 let pending,active=0;
 function record(method,args,result){
  if(!pending||method==='read')return result;
  pending.line=pending.field='';
  if((method==='set'||method==='compare')&&(pending.requested||Number.isInteger(args?.cell))){
   pending.line=cellReport(result,pending.zh);
   if(pending.line&&method==='set'){
    const inlet=result.nearestInlet;
    const nearest=/^CB\d{6}$/.test(inlet?.id)&&Number.isFinite(inlet.metres)&&inlet.metres>=0
     ? 'Nearest mapped inlet · '+inlet.id+' · '+inlet.metres+' m from '+result.distanceFrom+'\n':'';
    const c=result.selectedChange;
    const change=c.onlyDrainChanged&&!c.matchesReferenceExceptDrain
     ? 'Drainage alone · '+(c.deltaFromPriorCm>0?'+':'')+c.deltaFromPriorCm.toFixed(1)+' cm vs previous settings.\n':'';
    pending.field=nearest+change;
   }
  }
  return result;
 }
 function bind(engine,current){
  const run=engine.runTurn.bind(engine);
  engine.runTurn=async(question,options)=>{
   const turn={requested:/\bcell\b|格点|格子|号格|网格/i.test(question),zh:/[\u4e00-\u9fff]/.test(question)};
   // A simultaneous run makes action ownership ambiguous. Omit both notes.
   pending=++active===1?turn:null;
   try{
    const result=await run(question,options);
    if(!result||pending!==turn||!turn.line||!current()||options?.signal?.aborted)return result;
    const status=result.fieldTrial==='past'?'Earlier trial · the scene has since changed.':'Undo restores the previous scene.';
    const lines=result.fieldTrial?[turn.line,turn.field+status,result.text]:[result.text,turn.line];
    const text=lines.filter(Boolean).join('\n\n');
    const last=engine.history.at(-1);
    if(last?.role==='assistant')last.content=text;
    return {...result,text,presentation:null,privateData:null};
   }finally{active--;if(pending===turn)pending=undefined}
  };
 }
 return {record,bind};
}
