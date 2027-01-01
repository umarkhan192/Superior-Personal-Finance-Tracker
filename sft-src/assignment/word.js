// Small Open Packaging Convention writer. All parts are local, stored as XML or binary ZIP entries.
function zipParts(parts) {
 const encoder=new TextEncoder(),files=[],directory=[];
 const crcTable=Array.from({length:256},(_,n)=>{
   for(let j=0;j<8;j++)n=(n>>>1)^((n&1)?0xedb88320:0);
   return n>>>0;
 });
 const record=(...fields)=>{
   const buf=new Uint8Array(fields.reduce((size,field)=>size+(Array.isArray(field)?4:2),0));
   const view=new DataView(buf.buffer);
   let pos=0;
   for(const field of fields){
     if(Array.isArray(field)){view.setUint32(pos,field[0],true);pos+=4;}
     else{view.setUint16(pos,field,true);pos+=2;}
   }
   return buf;
 };
 let offset=0,dirSize=0;
 for(const [key,text] of Object.entries(parts)) {
   const data=text instanceof Uint8Array?text:encoder.encode(text),name=encoder.encode(key);
   let crc=-1;
   for(const x of data)crc=(crc>>>8)^crcTable[(crc^x)&255];
   const header=[20,0x800,0,0,33,[~crc],[data.length],[data.length],name.length,0];
   const local=record([0x04034b50],...header),central=record([0x02014b50],20,...header,0,0,0,[0],[offset]);
   files.push(local,name,data);directory.push(central,name);
   offset+=local.length+name.length+data.length;
   dirSize+=central.length+name.length;
 }
 const count=Object.keys(parts).length;
 return new Blob([...files,...directory,record([0x06054b50],0,0,count,count,[dirSize],[offset],0)],{type:'application/vnd.openxmlformats-officedocument.wordprocessingml.document'});
}
function wordParts(m) {
 const w='http://schemas.openxmlformats.org/wordprocessingml/2006/main',rel='http://schemas.openxmlformats.org/officeDocument/2006/relationships';
 const pkg='http://schemas.openxmlformats.org/package/2006/relationships';
 const kind='application/vnd.openxmlformats-officedocument.wordprocessingml.';
 const margin=Math.round(1440*Number(m.margin)/25.4),available=11906-2*margin;
 const assets={},relations=[],used=new Set();
 const run=(s,opts={})=>{
   const face=opts.font||m.font;
   return '<w:r><w:rPr><w:rFonts w:ascii="'+face+'" w:hAnsi="'+face+'" w:cs="'+face+'"/>'+
    (opts.bold?'<w:b/>':'')+(opts.italic?'<w:i/>':'')+'<w:color w:val="'+(opts.color||'202035')+'"/><w:sz w:val="'+(opts.pt||m.size)*2+'"/></w:rPr>'+
    '<w:t xml:space="preserve">'+esc(s).replaceAll('\n','</w:t><w:br/><w:t xml:space="preserve">')+'</w:t></w:r>';
 };
 let forced=false;
 const para=(s,o={})=>{
   const id=o.id||'Normal';
   const style='<w:pStyle w:val="'+id+'"/>'+(o.keep?'<w:keepNext/>':'')+(forced?'<w:pageBreakBefore/>':'')+'<w:widowControl/>'+
     (o.border?'<w:pBdr><w:bottom w:val="single" w:sz="12" w:space="8" w:color="'+m.accent+'"/></w:pBdr>':'')+
     '<w:spacing w:before="'+(o.before||0)+'" w:after="'+(o.after??150)+'" w:line="'+Math.round(240*(o.line||m.spacing))+'" w:lineRule="auto"/>'+
     (o.indent?'<w:ind w:left="420" w:hanging="420"/>':'')+'<w:jc w:val="'+(o.align||'left')+'"/>';
   forced=false;
   const body=o.raw?run(s,o):inline(s).map(t=>run(t.text,{...o,bold:o.bold||t.kind==='strong',italic:o.italic||t.kind==='em'})).join('');
   const content=o.link?'<w:hyperlink w:anchor="Section'+o.link+'">'+body+'</w:hyperlink>':
     o.anchor?'<w:bookmarkStart w:id="'+o.anchor+'" w:name="Section'+o.anchor+'"/>'+body+'<w:bookmarkEnd w:id="'+o.anchor+'"/>':body;
   return '<w:p><w:pPr>'+style+'</w:pPr>'+content+'</w:p>';
 };
 const sans={font:'Arial',line:1.15};
 const heading=(s,level=1,anchor)=>para(s,{anchor,id:'Heading'+level,pt:level===1?18:15,bold:true,keep:true,color:level===1?m.accent:'202035',before:245,after:120,line:1.2});
 const table=(rows,meta=false)=>{
   const cols=rows[0].length,width=Math.floor(available/cols);
   const border=['top','left','bottom','right','insideH','insideV'].map(edge=>'<w:'+edge+' w:val="single" w:sz="4" w:color="D9DDE7"/>').join('');
   const margins=['top','left','bottom','right'].map(edge=>'<w:'+edge+' w:w="110" w:type="dxa"/>').join('');
   const grid='<w:tblGrid>'+rows[0].map(()=>'<w:gridCol w:w="'+width+'"/>').join('')+'</w:tblGrid>';
   return '<w:tbl><w:tblPr><w:tblW w:w="'+available+'" w:type="dxa"/><w:tblBorders>'+border+'</w:tblBorders><w:tblLayout w:type="fixed"/><w:tblCellMar>'+margins+'</w:tblCellMar></w:tblPr>'+grid+
   rows.map((row,i)=>'<w:tr><w:trPr><w:cantSplit/>'+(!meta&&!i?'<w:tblHeader/>':'')+'</w:trPr>'+row.map((cell,j)=>{
     const isHead=meta?!j:!i;
     return '<w:tc><w:tcPr><w:tcW w:type="dxa" w:w="'+width+'"/>'+(isHead?'<w:shd w:val="clear" w:fill="EFF1F7"/>':'')+'</w:tcPr>'+para(cell,{...sans,pt:11,bold:isHead,after:0,color:isHead?m.accent:'202035',raw:meta})+'</w:tc>';
   }).join('')+'</w:tr>').join('')+'</w:tbl>';
 };
 function figure(b){
   const a=b.asset,id='pic'+b.key,file='media/figure'+b.key+'.jpg';
   if(!used.has(b.key)){
     assets['word/'+file]=Uint8Array.from(atob(a.data.split(',')[1]),c=>c.charCodeAt(0));
     relations.push('<Relationship Id="'+id+'" Type="'+rel+'/image" Target="'+file+'"/>');
     used.add(b.key);
   }
   const factor=Math.min(9525,available*635/a.width,115*36000/a.height);
   const extent='cx="'+Math.round(a.width*factor)+'" cy="'+Math.round(a.height*factor)+'"';
   const draw='http://schemas.openxmlformats.org/drawingml/2006/';
   const name='id="'+b.num+'" name="Figure '+b.num+'" descr="'+esc(b.text)+'"';
   const xml='<w:p><w:pPr><w:keepNext/>'+(forced?'<w:pageBreakBefore/>':'')+'<w:jc w:val="center"/></w:pPr><w:r><w:drawing>'+
     '<wp:inline xmlns:wp="'+draw+'wordprocessingDrawing"><wp:extent '+extent+'/><wp:docPr '+name+'/>'+
     '<a:graphic xmlns:a="'+draw+'main"><a:graphicData uri="'+draw+'picture"><pic:pic xmlns:pic="'+draw+'picture">'+
     '<pic:nvPicPr><pic:cNvPr '+name+'/><pic:cNvPicPr/></pic:nvPicPr>'+
     '<pic:blipFill><a:blip r:embed="'+id+'"/><a:stretch><a:fillRect/></a:stretch></pic:blipFill>'+
     '<pic:spPr><a:xfrm><a:off x="0" y="0"/><a:ext '+extent+'/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></pic:spPr>'+
     '</pic:pic></a:graphicData></a:graphic></wp:inline></w:drawing></w:r></w:p>';
   forced=false;
   return xml+para('Figure '+b.num+(b.text?'   '+b.text:''),{...sans,pt:10,align:'center',color:m.accent,before:80,raw:true});
 }
 const academy=m.theme==='academy';
 const align=academy||m.theme==='classic'?'center':'left';
 const out=[
  para(m.school,{...sans,bold:true,pt:academy?20:15,color:m.accent,border:true,align,raw:true}),
  ...(m.department?[para(m.department,{...sans,pt:12,align,before:170,raw:true})]:[]),
  para(m.label.toUpperCase(),{...sans,bold:true,color:m.accent,pt:11,before:m.coverOn?(academy?1720:1280):200,align,raw:true}),
  para(m.title,{id:'Title',font:m.theme==='botanical'?'Arial':'Georgia',pt:m.coverOn?31:24,bold:true,line:1.1,after:310,align,raw:true}),
  para(m.course,{...sans,color:m.accent,pt:16,after:m.coverOn?(academy?1450:1040):250,align,raw:true})
 ];
 if(m.details.length)out.push(table(m.details,true));
 forced=m.coverOn;
 if(m.clo)out.push(heading('Learning outcomes'),para(m.clo));
 if(m.toc&&m.headings.length)out.push(heading('Contents'),...m.headings.map((h,i)=>para((i+1)+'.  '+h,{after:90,link:i+1,color:m.accent})));
 for(const b of m.blocks){
   switch(b.kind){
    case 'figure':out.push(figure(b));break;
    case 'break':forced=true;break;
    case 'h2':out.push(heading((m.numbered?b.num+'.  ':'')+b.text,1,b.num));break;
    case 'h3':out.push(heading(b.text,2));break;
    case 'ul':case 'ol':out.push(...b.items.map((item,i)=>para((b.kind==='ul'?'•  ':(i+1)+'.  ')+item,{after:70,indent:true})));break;
    case 'table':out.push(para('',{after:0,pt:2,keep:true}),table(tableRows(b.items)),para('',{pt:3,after:100}));break;
    case 'blockquote':out.push(para(b.text,{italic:true,color:m.accent}));break;
    case 'pre':out.push(para(b.text,{font:'Consolas',pt:10,line:1.15,raw:true}));break;
    default:out.push(para(b.text,{align:m.justify?'both':'left'}));
   }
 }
 if(m.references.length)out.push(heading('References'),...m.references.map(r=>para(r,{indent:true})));
 const sect='<w:sectPr><w:footerReference w:type="default" r:id="rId2"/><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="'+margin+'" w:right="'+margin+'" w:bottom="'+margin+'" w:left="'+margin+'" w:header="566" w:footer="566" w:gutter="0"/>'+(m.coverOn?'<w:titlePg/>':'')+'</w:sectPr>';
 const styles=['Normal','Title','Heading1','Heading2'].map((id,i)=>'<w:style w:type="paragraph" w:styleId="'+id+'"'+(i?'':' w:default="1"')+'><w:name w:val="'+['Normal','Title','heading 1','heading 2'][i]+'"/>'+(i?'<w:basedOn w:val="Normal"/>':'')+'<w:qFormat/>'+(i>=2?'<w:pPr><w:outlineLvl w:val="'+(i-2)+'"/></w:pPr>':'')+'</w:style>').join('');
 return {
  ...assets,
  '[Content_Types].xml':'<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="jpg" ContentType="image/jpeg"/><Default Extension="xml" ContentType="application/xml"/>'+['document','styles','footer1'].map((n,i)=>'<Override PartName="/word/'+n+'.xml" ContentType="'+kind+['document.main','styles','footer'][i]+'+xml"/>').join('')+'</Types>',
  '_rels/.rels':'<Relationships xmlns="'+pkg+'"><Relationship Id="rId1" Type="'+rel+'/officeDocument" Target="word/document.xml"/></Relationships>',
  'word/_rels/document.xml.rels':'<Relationships xmlns="'+pkg+'"><Relationship Id="rId1" Type="'+rel+'/styles" Target="styles.xml"/><Relationship Id="rId2" Type="'+rel+'/footer" Target="footer1.xml"/>'+relations.join('')+'</Relationships>',
  'word/styles.xml':'<w:styles xmlns:w="'+w+'">'+styles+'</w:styles>',
  'word/footer1.xml':'<w:ftr xmlns:w="'+w+'"><w:p><w:pPr><w:jc w:val="right"/></w:pPr>'+run((m.course?m.course+'   /   ':'')+'Page ',{...sans,pt:9,color:m.accent})+'<w:fldSimple w:instr="PAGE"><w:r><w:t>1</w:t></w:r></w:fldSimple></w:p></w:ftr>',
  'word/document.xml':'<w:document xmlns:w="'+w+'" xmlns:r="'+rel+'"><w:body>'+out.join('')+sect+'</w:body></w:document>'
 };
}
