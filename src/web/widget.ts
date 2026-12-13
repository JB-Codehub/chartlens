export function widget(container: HTMLElement, toolbar: boolean) {
  const doc = container.ownerDocument,
    host = doc.createElement("div");
  const root = host.attachShadow({ mode: "open" });
  root.innerHTML = `<style>
:host{display:flex;flex-direction:column;position:relative;--bg:#0c1423;--fg:#e4ecf9;--muted:#98abc6;--border:#223148;--panel:#111e32;--focus:#88acff;background:var(--bg);color:var(--fg);font:13px system-ui;font-variant-numeric:tabular-nums;color-scheme:dark;container-type:inline-size;overflow:hidden}
:host(.light){--bg:white;--panel:#f4f7fc;--fg:#15253b;--muted:#516887;--focus:#275bcc;--border:#dce3ef;color-scheme:light}
:host(:fullscreen){width:100vw!important;height:100vh!important}
header,footer,section,nav{display:flex;align-items:center;gap:5px;padding:6px 10px;overflow:auto;scrollbar-width:thin;white-space:nowrap;flex:none}
header,section{border-bottom:1px solid var(--border)}footer{border-top:1px solid var(--border)}
section{color:var(--muted);height:29px;font-size:12px}section span{overflow:auto;scrollbar-width:none}section strong,section output{flex:none}section output{max-width:32%;scrollbar-width:none}section output:before{content:'● ';color:currentColor}section output[title="connected"]{color:#14baa0}section output[title="reconnecting"],section output[title="stale"]{color:#e6b450}
header,footer{scrollbar-width:thin}header button,footer button,select{flex:none}header button[aria-label="Theme"]{margin-left:auto}
strong{color:var(--fg);font-size:16px}output{order:-1;color:var(--focus);max-width:43%;overflow:auto}
main{position:relative;flex:1;min-height:0}
button,input,select{background:transparent;color:inherit;border:1px solid transparent;border-radius:6px;padding:6px 8px;font:inherit;cursor:pointer;min-height:32px}
select,input,option,button:hover,button:focus-visible,button.active{background:var(--panel);border-color:var(--border)}button:hover,button.active{color:var(--focus)}
nav,aside{position:absolute;z-index:2;background:var(--panel);border:1px solid var(--border);border-radius:10px;box-shadow:0 6px 20px #0002}
nav{bottom:34px;left:45%;transform:translateX(-50%);padding:2px;gap:1px;max-width:90%}
nav button{font-size:16px;min-width:30px;padding:4px}
aside{top:52px;right:10px;width:min(360px,90%);padding:12px;max-height:75%;overflow:auto;box-sizing:border-box;white-space:pre-line;line-height:1.7}
[hidden]{display:none!important}
@container(max-width:650px){header,section,footer{padding:4px;gap:2px}button,select{min-height:37px}section{font-size:11px}section strong{font-size:13px}section{column-gap:6px}nav{left:50%}}
</style><header></header><section><strong></strong><span></span><output role="status"></output></section><main><nav></nav></main><footer></footer><aside hidden></aside>`;
  const main = root.querySelector("main")!,
    top = root.querySelector("header")!,
    bottom = root.querySelector("footer")!,
    nav = root.querySelector("nav")!,
    panel = root.querySelector("aside")!;
  if (!toolbar)
    for (const el of [top, bottom, nav, root.querySelector("section")!])
      el.hidden = true;
  function button(
    parent: HTMLElement,
    title: string,
    label: string,
    action: () => void,
  ) {
    const b = doc.createElement("button");
    b.title = title;
    b.setAttribute("aria-label", title);
    b.textContent = label;
    b.onclick = action;
    parent.append(b);
    return b;
  }
  function select(
    parent: HTMLElement,
    title: string,
    list: string[],
    value: string,
    action: (v: string) => void,
  ) {
    const s = doc.createElement("select");
    s.title = title;
    s.setAttribute("aria-label", title);
    for (const v of list) {
      const o = doc.createElement("option");
      o.textContent = v;
      s.append(o);
    }
    s.value = value;
    s.onchange = () => action(s.value);
    parent.append(s);
    return s;
  }
  function show(text: string) {
    panel.hidden = false;
    panel.replaceChildren();
    button(panel, "Close", "×", () => (panel.hidden = true));
    panel.append(text + "\n");
  }
  container.append(host);
  return {
    root,
    host,
    main,
    top,
    bottom,
    nav,
    panel,
    button,
    select,
    show,
    status: root.querySelector("output")!,
    price: root.querySelector("strong")!,
    info: root.querySelector("span")!,
  };
}
