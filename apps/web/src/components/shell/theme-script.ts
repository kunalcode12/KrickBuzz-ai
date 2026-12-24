export const THEME_KEY = 'krikbuzz.theme';

/** Runs before the first paint, so a saved dark theme never flashes white. */
export const themeScript = `try{var t=localStorage.getItem('${THEME_KEY}');if(t==='light'||t==='dark')document.documentElement.dataset.theme=t}catch(e){}`;
