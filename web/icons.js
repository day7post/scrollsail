const paths={
  open:'M3 8V5h7l2 3h9v4M2 11h20l-3 9H5Z',
  plus:'M12 5v14M5 12h14',minus:'M5 12h14',
  screen:'M9 4H3v5M15 4h6v5M3 15v5h6M21 15v5h-6M12 7v10m-4-4 4 4 4-4',
  film:'M3 4h18v16H3zM7 4v16M17 4v16M3 8h4m10 0h4M3 12h4m10 0h4M3 16h4m10 0h4',
  export:'M12 3v12m-5-5 5 5 5-5M4 15v5h16v-5',
  undo:'M9 4 3 10l6 6M4 10h9c5 0 8 3 8 9',
  redo:'M15 4l6 6-6 6m5-6h-9c-5 0-8 3-8 9',
  close:'M5 5l14 14M19 5 5 19',
  help:'M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0ZM9 9a3 3 0 1 1 5 2.25C12.5 12.3 12 12.6 12 14M12 17v.25',
  check:'m4 12 5 5L20 6',
  done:'M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0ZM7.5 12l3 3 6-6',
  bottom:'M6 9l6 6 6-6',top:'M6 15l6-6 6 6',
  back:'M15 6l-6 6 6 6',next:'M9 6l6 6-6 6',
  order:'M7 3v18M3 7l4-4 4 4M17 3v18m-4-4 4 4 4-4',
  trash:'M3.5 6h17M6 6l1 15h10l1-15M9 6V3h6v3M10 10v7m4-7v7',
  vertical:'M4 3h16v7H4zM4 14h16v7H4z',
  horizontal:'M3 4h7v16H3zM14 4h7v16h-7z',
  crop:'M6 2v16h16M2 6h16v16M14 10l7-7',
  mask:'M4 6h16v12H4zM4 13l7-7M7 18 19 6M14 18l6-6',
  join:'M4 8V3h16v5M4 16v5h16v-5M2 12h3m4 0h6m4 0h3',
  zoom:'M16 4h5v5M8 4H3v5m0 6v5h5m8 0h5v-5',
  lock:'M5 10h14v11H5zM8 10V7a4 4 0 0 1 8 0v3M12 14v3',
  bolt:'M14 2 4 14h7l-1 8 10-12h-8Z',
  warning:'M12 3 1.7 21h20.6ZM12 9v5m0 3v.5',
  drag:'M9 5v1m6-1v1m-6 6v1m6-1v1m-6 6v1m6-1v1',
  cut:'M3 5h18M3 19h18M12 2v6m-3 1 3 3 3-3m-6 6 3-3 3 3m-3 1v6',
  layers:'M2 8l10-5 10 5-10 5-10-5ZM2 12l10 5 10-5M2 16l10 5 10-5',
  aim:'M4 7V4h3m10 0h3v3m0 10v3h-3M7 20H4v-3M7 12h10m-5-5v10',
  reset:'M4 4v6h6M5 9a8 8 0 1 1 0 7',
  copy:'M9 8h11v13H9zM5 16H3V3h12v2',
  edit:'m4 16 12-12 4 4L8 20l-5 1ZM13 7l4 4',
  image:'M3 4h18v16H3ZM4 18l6-6 3 3 3-3 4 4M9 9a1 1 0 1 1-2 0 1 1 0 0 1 2 0Z',
  doc:'M6 3h8l5 5v13H6ZM14 3v6h5M9 13h7m-7 4h5',
  eye:'M2 12Q12-3 22 12 12 27 2 12ZM15 12a3 3 0 1 1-6 0 3 3 0 0 1 6 0Z',
  hide:'M4 4l16 16M3 12q1-2 3-4m4-2q7-2 12 6l-3 4M2 12q6 8 14 6',
  stop:'M6 6h12v12H6Z',
  tune:'M4 6h8m4 0h4M4 12h3m4 0h9M4 18h9m4 0h3M13 4v4m-4 2v4m6 2v4',
  up:'M12 4v16M6 10l6-6 6 6',down:'M12 4v16m-6-6 6 6 6-6',
  pan:'M12 2v20M2 12h20m-4-4 4 4-4 4M6 8l-4 4 4 4m2-10 4-4 4 4M8 18l4 4 4-4',
  info:'M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0ZM12 11v6M12 7v.3',
  addImage:'M18 14v7m-3.5-3.5h7M3 19h8M3 19V4h17v7M3 17l5-5 4 4 3-3M10 9a1 1 0 1 1-2 0 1 1 0 0 1 2 0Z'
}
export const sprite='<svg xmlns="http://www.w3.org/2000/svg" aria-hidden="true" width="0" height="0" class="sprite">'+
  Object.entries(paths).map(([name,d])=>'<symbol id="i-'+name+'" viewBox="0 0 24 24"><path d="'+d+'"/></symbol>').join('')+'</svg>'
export function markup(name){
  if(!paths[name]) throw Error(name)
  return '<svg class="ico" aria-hidden="true"><use href="#i-'+name+'"></use></svg>'
}
