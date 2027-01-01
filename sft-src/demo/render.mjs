// Make a single file for the installable app's offline demo and the downloadable preview.
export function renderDemo(index,style,script,assignment,sample) {
  const csp = '<meta http-equiv="Content-Security-Policy" content="default-src \'none\'; style-src \'unsafe-inline\'; script-src \'unsafe-inline\'; img-src data:; font-src data:; frame-src blob: data:; connect-src \'none\'; base-uri \'none\'; form-action \'none\'">';
  const head = index.slice(0,index.indexOf('<script src="https://'))
    .replace(/<link [^>]+>|<script src="pwa.js" defer><\/script>/g,'')
    .replace('<title>SUPERIOR | Smart Personal Finance</title>',csp+'<title>Superior Finance · Demo</title>')
    .replace('<body>','<body class="demo-mode">')
    .replaceAll('href="assignment.html"','href="#"')
    .replace('</head>',()=>'<style>'+style+'\n#sftInstallApp,.v67-settings-card:has(#restoreFile),.v67-settings-card:has([data-action="reset-password"]){display:none!important}</style></head>');
  if(head.includes('src="https://') || !head.includes(csp)) throw new Error('Review demo imports');
  const standalone='const makerFile = URL.createObjectURL(new Blob(['+JSON.stringify(assignment).replaceAll("<","\\u003c")+'],{type:"text/html;charset=utf-8"}));document.querySelectorAll("#assignmentLink,.open-maker").forEach(a=>a.href=makerFile);';
  const js=sample+'\n'+standalone+'\n'+script;
  return head+'<script>\n'+js.replaceAll('</script','<\\/script')+'\n</script>\n</body></html>\n';
}
