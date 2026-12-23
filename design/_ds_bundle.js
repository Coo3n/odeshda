/* @ds-bundle: {"format":4,"namespace":"SupergeilDesignSystem_a3156e","components":[{"name":"Button","sourcePath":"components/core/Button.jsx"},{"name":"Eyebrow","sourcePath":"components/core/Eyebrow.jsx"},{"name":"Icon","sourcePath":"components/core/Icon.jsx"},{"name":"ICON_NAMES","sourcePath":"components/core/Icon.jsx"},{"name":"IconButton","sourcePath":"components/core/IconButton.jsx"},{"name":"Input","sourcePath":"components/core/Input.jsx"},{"name":"Logo","sourcePath":"components/core/Logo.jsx"},{"name":"Spinner","sourcePath":"components/core/Spinner.jsx"},{"name":"TextButton","sourcePath":"components/core/TextButton.jsx"},{"name":"Wordmark","sourcePath":"components/core/Wordmark.jsx"},{"name":"MirrorViewport","sourcePath":"components/mirror/MirrorViewport.jsx"},{"name":"PipPreview","sourcePath":"components/mirror/PipPreview.jsx"},{"name":"StatusCaption","sourcePath":"components/mirror/StatusCaption.jsx"},{"name":"BackdropPicker","sourcePath":"components/overlay/BackdropPicker.jsx"},{"name":"Sheet","sourcePath":"components/overlay/Sheet.jsx"},{"name":"UploadSlot","sourcePath":"components/overlay/UploadSlot.jsx"},{"name":"Dock","sourcePath":"components/wardrobe/Dock.jsx"},{"name":"FilterTabs","sourcePath":"components/wardrobe/FilterTabs.jsx"},{"name":"GarmentRail","sourcePath":"components/wardrobe/GarmentRail.jsx"},{"name":"GarmentTile","sourcePath":"components/wardrobe/GarmentTile.jsx"}],"sourceHashes":{"components/core/Button.jsx":"da34e0960c5b","components/core/Eyebrow.jsx":"942ebd896fdd","components/core/Icon.jsx":"7b92903cd371","components/core/IconButton.jsx":"7bc40419ce77","components/core/Input.jsx":"9222ad761c88","components/core/Logo.jsx":"6b067e9b7a15","components/core/Spinner.jsx":"99ef04ece33c","components/core/TextButton.jsx":"a2cfe438a880","components/core/Wordmark.jsx":"a431d3e6294c","components/mirror/MirrorViewport.jsx":"01d73fdfbe8a","components/mirror/PipPreview.jsx":"485622ed303a","components/mirror/StatusCaption.jsx":"96748217a728","components/overlay/BackdropPicker.jsx":"1e0a9bb15e42","components/overlay/Sheet.jsx":"688637e6c286","components/overlay/UploadSlot.jsx":"0de31237e86a","components/wardrobe/Dock.jsx":"f04409a90ac1","components/wardrobe/FilterTabs.jsx":"a9c24c3aa3c4","components/wardrobe/GarmentRail.jsx":"99a1bb063ee3","components/wardrobe/GarmentTile.jsx":"cbd0519eff12","tailwind.preset.js":"98e2f9f787f1","ui_kits/mirror/AccountSheet.jsx":"f51e163c85a3","ui_kits/mirror/App.jsx":"338f7dc4ab78","ui_kits/mirror/AvatarCapture.jsx":"f68b7475e2cd","ui_kits/mirror/EditAvatarSheet.jsx":"e98c7c52a700","ui_kits/mirror/Mannequin.jsx":"a751f63fa3a7","ui_kits/mirror/Onboarding.jsx":"e919cb5f7629","ui_kits/mirror/TopBar.jsx":"cfbde05d1478","ui_kits/mirror/WardrobeDock.jsx":"1b24dbfb988d","ui_kits/mirror/api.js":"1ca2fe61eec9","ui_kits/mirror/data.js":"e982c0ba73f2","ui_kits/mirror/tweaks-panel.jsx":"d259e3a86f73"},"inlinedExternals":[],"unexposedExports":[]} */

(() => {

const __ds_ns = (window.SupergeilDesignSystem_a3156e = window.SupergeilDesignSystem_a3156e || {});

const __ds_scope = {};

(__ds_ns.__errors = __ds_ns.__errors || []);

// components/core/Eyebrow.jsx
try { (() => {
function _extends() { return _extends = Object.assign ? Object.assign.bind() : function (n) { for (var e = 1; e < arguments.length; e++) { var t = arguments[e]; for (var r in t) ({}).hasOwnProperty.call(t, r) && (n[r] = t[r]); } return n; }, _extends.apply(null, arguments); }
function Eyebrow({
  as: Tag = 'span',
  tone = 'secondary',
  className = '',
  children,
  ...rest
}) {
  const cls = ['sg-eyebrow', tone === 'primary' && 'sg-eyebrow--primary', className].filter(Boolean).join(' ');
  return /*#__PURE__*/React.createElement(Tag, _extends({
    className: cls
  }, rest), children);
}
Object.assign(__ds_scope, { Eyebrow });
})(); } catch (e) { __ds_ns.__errors.push({ path: "components/core/Eyebrow.jsx", error: String((e && e.message) || e) }); }

// components/core/Icon.jsx
try { (() => {
function _extends() { return _extends = Object.assign ? Object.assign.bind() : function (n) { for (var e = 1; e < arguments.length; e++) { var t = arguments[e]; for (var r in t) ({}).hasOwnProperty.call(t, r) && (n[r] = t[r]); } return n; }, _extends.apply(null, arguments); }
// Lucide 0.460.0 glyph bodies (ISC). Generated from assets/icons/*.svg — add icons there, not by hand.
const ICONS = {
  "plus": "<path d=\"M5 12h14\" /><path d=\"M12 5v14\" />",
  "x": "<path d=\"M18 6 6 18\" /><path d=\"m6 6 12 12\" />",
  "check": "<path d=\"M20 6 9 17l-5-5\" />",
  "user-round": "<circle cx=\"12\" cy=\"8\" r=\"5\" /><path d=\"M20 21a8 8 0 0 0-16 0\" />",
  "camera": "<path d=\"M14.5 4h-5L7 7H4a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2V9a2 2 0 0 0-2-2h-3l-2.5-3z\" /><circle cx=\"12\" cy=\"13\" r=\"3\" />",
  "video": "<path d=\"m16 13 5.223 3.482a.5.5 0 0 0 .777-.416V7.87a.5.5 0 0 0-.752-.432L16 10.5\" /><rect x=\"2\" y=\"6\" width=\"14\" height=\"12\" rx=\"2\" />",
  "eraser": "<path d=\"m7 21-4.3-4.3c-1-1-1-2.5 0-3.4l9.6-9.6c1-1 2.5-1 3.4 0l5.6 5.6c1 1 1 2.5 0 3.4L13 21\" /><path d=\"M22 21H7\" /><path d=\"m5 11 9 9\" />",
  "upload": "<path d=\"M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4\" /><polyline points=\"17 8 12 3 7 8\" /><line x1=\"12\" x2=\"12\" y1=\"3\" y2=\"15\" />",
  "image-plus": "<path d=\"M16 5h6\" /><path d=\"M19 2v6\" /><path d=\"M21 11.5V19a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h7.5\" /><path d=\"m21 15-3.086-3.086a2 2 0 0 0-2.828 0L6 21\" /><circle cx=\"9\" cy=\"9\" r=\"2\" />",
  "scan-face": "<path d=\"M3 7V5a2 2 0 0 1 2-2h2\" /><path d=\"M17 3h2a2 2 0 0 1 2 2v2\" /><path d=\"M21 17v2a2 2 0 0 1-2 2h-2\" /><path d=\"M7 21H5a2 2 0 0 1-2-2v-2\" /><path d=\"M8 14s1.5 2 4 2 4-2 4-2\" /><path d=\"M9 9h.01\" /><path d=\"M15 9h.01\" />",
  "person-standing": "<circle cx=\"12\" cy=\"5\" r=\"1\" /><path d=\"m9 20 3-6 3 6\" /><path d=\"m6 8 6 2 6-2\" /><path d=\"M12 10v4\" />",
  "webcam": "<circle cx=\"12\" cy=\"10\" r=\"8\" /><circle cx=\"12\" cy=\"10\" r=\"3\" /><path d=\"M7 22h10\" /><path d=\"M12 22v-4\" />",
  "arrow-right": "<path d=\"M5 12h14\" /><path d=\"m12 5 7 7-7 7\" />",
  "rotate-3d": "<path d=\"M16.466 7.5C15.643 4.237 13.952 2 12 2 9.239 2 7 6.477 7 12s2.239 10 5 10c.342 0 .677-.069 1-.2\" /><path d=\"m15.194 13.707 3.814 1.86-1.86 3.814\" /><path d=\"M19 15.57c-1.804.885-4.274 1.43-7 1.43-5.523 0-10-2.239-10-5s4.477-5 10-5c4.838 0 8.873 1.718 9.8 4\" />",
  "zoom-in": "<circle cx=\"11\" cy=\"11\" r=\"8\" /><line x1=\"21\" x2=\"16.65\" y1=\"21\" y2=\"16.65\" /><line x1=\"11\" x2=\"11\" y1=\"8\" y2=\"14\" /><line x1=\"8\" x2=\"14\" y1=\"11\" y2=\"11\" />",
  "shirt": "<path d=\"M20.38 3.46 16 2a4 4 0 0 1-8 0L3.62 3.46a2 2 0 0 0-1.34 2.23l.58 3.47a1 1 0 0 0 .99.84H6v10c0 1.1.9 2 2 2h8a2 2 0 0 0 2-2V10h2.15a1 1 0 0 0 .99-.84l.58-3.47a2 2 0 0 0-1.34-2.23z\" />",
  "log-out": "<path d=\"M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4\" /><polyline points=\"16 17 21 12 16 7\" /><line x1=\"21\" x2=\"9\" y1=\"12\" y2=\"12\" />",
  "trash-2": "<path d=\"M3 6h18\" /><path d=\"M19 6v14c0 1-1 2-2 2H7c-1 0-2-1-2-2V6\" /><path d=\"M8 6V4c0-1 1-2 2-2h4c1 0 2 1 2 2v2\" /><line x1=\"10\" x2=\"10\" y1=\"11\" y2=\"17\" /><line x1=\"14\" x2=\"14\" y1=\"11\" y2=\"17\" />",
  "chevron-right": "<path d=\"m9 18 6-6-6-6\" />",
  "mail": "<rect width=\"20\" height=\"16\" x=\"2\" y=\"4\" rx=\"2\" /><path d=\"m22 7-8.97 5.7a1.94 1.94 0 0 1-2.06 0L2 7\" />",
  "lock": "<rect width=\"18\" height=\"11\" x=\"3\" y=\"11\" rx=\"2\" ry=\"2\" /><path d=\"M7 11V7a5 5 0 0 1 10 0v4\" />",
  "move-horizontal": "<path d=\"m18 8 4 4-4 4\" /><path d=\"M2 12h20\" /><path d=\"m6 8-4 4 4 4\" />"
};
function Icon({
  name,
  size = 16,
  strokeWidth = 2,
  title,
  className,
  style,
  ...rest
}) {
  const body = ICONS[name];
  if (!body) return null;
  return /*#__PURE__*/React.createElement("svg", _extends({
    xmlns: "http://www.w3.org/2000/svg",
    width: size,
    height: size,
    viewBox: "0 0 24 24",
    fill: "none",
    stroke: "currentColor",
    strokeWidth: strokeWidth,
    strokeLinecap: "round",
    strokeLinejoin: "round",
    role: title ? 'img' : undefined,
    "aria-label": title,
    "aria-hidden": title ? undefined : true,
    className: className,
    style: {
      display: 'block',
      flex: 'none',
      ...style
    },
    dangerouslySetInnerHTML: {
      __html: body
    }
  }, rest));
}
const ICON_NAMES = Object.keys(ICONS);
Object.assign(__ds_scope, { Icon, ICON_NAMES });
})(); } catch (e) { __ds_ns.__errors.push({ path: "components/core/Icon.jsx", error: String((e && e.message) || e) }); }

// components/core/IconButton.jsx
try { (() => {
function _extends() { return _extends = Object.assign ? Object.assign.bind() : function (n) { for (var e = 1; e < arguments.length; e++) { var t = arguments[e]; for (var r in t) ({}).hasOwnProperty.call(t, r) && (n[r] = t[r]); } return n; }, _extends.apply(null, arguments); }
const ICON_PX = {
  xs: 12,
  sm: 14,
  md: 16,
  lg: 20
};
function IconButton({
  icon,
  label,
  variant = 'outline',
  size = 'md',
  type = 'button',
  className = '',
  children,
  ...rest
}) {
  const cls = ['sg-iconbtn', 'sg-iconbtn--' + variant, size !== 'md' && 'sg-iconbtn--' + size, className].filter(Boolean).join(' ');
  return /*#__PURE__*/React.createElement("button", _extends({
    type: type,
    className: cls,
    "aria-label": label,
    title: label
  }, rest), children || /*#__PURE__*/React.createElement(__ds_scope.Icon, {
    name: icon,
    size: ICON_PX[size] || 16
  }));
}
Object.assign(__ds_scope, { IconButton });
})(); } catch (e) { __ds_ns.__errors.push({ path: "components/core/IconButton.jsx", error: String((e && e.message) || e) }); }

// components/core/Input.jsx
try { (() => {
function _extends() { return _extends = Object.assign ? Object.assign.bind() : function (n) { for (var e = 1; e < arguments.length; e++) { var t = arguments[e]; for (var r in t) ({}).hasOwnProperty.call(t, r) && (n[r] = t[r]); } return n; }, _extends.apply(null, arguments); }
function Input({
  label,
  hint,
  error,
  id,
  className = '',
  style,
  ...rest
}) {
  const auto = React.useId();
  const fid = id || auto;
  return /*#__PURE__*/React.createElement("div", {
    className: ['sg-field', error && 'sg-field--error', className].filter(Boolean).join(' '),
    style: style
  }, label ? /*#__PURE__*/React.createElement("label", {
    className: "sg-field__label",
    htmlFor: fid
  }, label) : null, /*#__PURE__*/React.createElement("input", _extends({
    id: fid,
    className: "sg-input",
    "aria-invalid": error ? true : undefined
  }, rest)), error || hint ? /*#__PURE__*/React.createElement("span", {
    className: "sg-field__hint"
  }, error || hint) : null);
}
Object.assign(__ds_scope, { Input });
})(); } catch (e) { __ds_ns.__errors.push({ path: "components/core/Input.jsx", error: String((e && e.message) || e) }); }

// components/core/Logo.jsx
try { (() => {
// Outlined from Plus Jakarta Sans ExtraBold at 100 units/em (generated — do not hand-edit the path data).
const WORD = {
  "d": "M33.70 1.20L33.70 1.20Q26.70 1.20 20.55-1.35Q14.40-3.90 9.95-8.60Q5.50-13.30 3.30-19.70L3.30-19.70L16-25.40Q18.80-19.30 23.75-15.80Q28.70-12.30 34.70-12.30L34.70-12.30Q37.90-12.30 40.20-13.30Q42.50-14.30 43.80-16.05Q45.10-17.80 45.10-20.20L45.10-20.20Q45.10-22.80 43.50-24.65Q41.90-26.50 38.50-27.60L38.50-27.60L23.90-32.40Q15-35.30 10.50-40.65Q6-46 6-53.50L6-53.50Q6-60.10 9.25-65.10Q12.50-70.10 18.35-72.90Q24.20-75.70 31.80-75.70L31.80-75.70Q38.50-75.70 44.20-73.40Q49.90-71.10 54.05-66.90Q58.20-62.70 60.30-56.80L60.30-56.80L47.70-51.10Q45.60-56.30 41.40-59.25Q37.20-62.20 31.80-62.20L31.80-62.20Q28.70-62.20 26.30-61.20Q23.90-60.20 22.60-58.35Q21.30-56.50 21.30-54.10L21.30-54.10Q21.30-51.50 23-49.55Q24.70-47.60 28.10-46.50L28.10-46.50L42.40-41.90Q51.40-39 55.85-33.80Q60.30-28.60 60.30-21.10L60.30-21.10Q60.30-14.60 56.90-9.55Q53.50-4.50 47.55-1.65Q41.60 1.20 33.70 1.20ZM98.90 1.20L98.90 1.20Q90.10 1.20 83.20-2.50Q76.30-6.20 72.35-12.65Q68.40-19.10 68.40-27.30L68.40-27.30L68.40-74.50L83.90-74.50L83.90-28.30Q83.90-23.90 85.85-20.35Q87.80-16.80 91.20-14.80Q94.60-12.80 98.90-12.80L98.90-12.80Q103.30-12.80 106.65-14.80Q110-16.80 111.95-20.35Q113.90-23.90 113.90-28.30L113.90-28.30L113.90-74.50L129.40-74.50L129.40-27.30Q129.40-19.10 125.45-12.65Q121.50-6.20 114.60-2.50Q107.70 1.20 98.90 1.20ZM155.20 0L139.70 0L139.70-74.50L168.30-74.50Q176.00-74.50 181.95-71.80Q187.90-69.10 191.30-63.80Q194.70-58.50 194.70-50.70L194.70-50.70Q194.70-43.10 191.25-37.80Q187.80-32.50 181.85-29.75Q175.90-27 168.30-27L168.30-27L155.20-27L155.20 0ZM155.20-61L155.20-40.50L168.40-40.50Q171.70-40.50 174.10-41.80Q176.50-43.10 177.85-45.40Q179.20-47.70 179.20-50.70L179.20-50.70Q179.20-53.80 177.85-56.10Q176.50-58.40 174.10-59.70Q171.70-61 168.40-61L168.40-61L155.20-61ZM252.70 0L202.60 0L202.60-74.50L252.70-74.50L252.70-61L218.10-61L218.10-44.10L250.70-44.10L250.70-30.60L218.10-30.60L218.10-13.50L252.70-13.50L252.70 0ZM275.00 0L259.50 0L259.50-74.50L288.00-74.50Q295.70-74.50 301.65-71.80Q307.60-69.10 311.00-63.80Q314.40-58.50 314.40-50.70L314.40-50.70Q314.40-43.10 310.90-37.75Q307.40-32.40 301.50-29.70L301.50-29.70L318.50 0L301.10 0L286.00-27L275.00-27L275.00 0ZM275.00-61L275.00-40.50L288.10-40.50Q291.40-40.50 293.80-41.80Q296.20-43.10 297.55-45.40Q298.90-47.70 298.90-50.70L298.90-50.70Q298.90-53.80 297.55-56.10Q296.20-58.40 293.80-59.70Q291.40-61 288.10-61L288.10-61L275.00-61ZM360 1.20L360 1.20Q352 1.20 345.10-1.70Q338.20-4.60 333-9.80Q327.80-15 324.90-22Q322-29 322-37.30Q322-45.60 324.80-52.65Q327.60-59.70 332.70-64.85Q337.80-70 344.65-72.85Q351.50-75.70 359.60-75.70Q367.70-75.70 374.15-73Q380.60-70.30 385.10-65.80Q389.60-61.30 391.50-55.80L391.50-55.80L377.80-49.20Q375.90-54.60 371.15-58.15Q366.40-61.70 359.60-61.70L359.60-61.70Q353-61.70 348-58.60Q343-55.50 340.25-50.05Q337.50-44.60 337.50-37.30Q337.50-30 340.40-24.50Q343.30-19 348.35-15.90Q353.40-12.80 360-12.80L360-12.80Q365.10-12.80 369.55-14.75Q374-16.70 376.75-20.40Q379.50-24.10 379.50-29.30L379.50-29.30L379.50-29.50L359.60-29.50L359.60-42.50L395-42.50L395-34.60Q395-25.50 392-18.75Q389-12 383.95-7.55Q378.90-3.10 372.65-0.95Q366.40 1.20 360 1.20ZM452.70 0L402.60 0L402.60-74.50L452.70-74.50L452.70-61L418.10-61L418.10-44.10L450.70-44.10L450.70-30.60L418.10-30.60L418.10-13.50L452.70-13.50L452.70 0ZM475 0L459.50 0L459.50-74.50L475-74.50L475 0ZM533.20 0L486.20 0L486.20-74.50L501.70-74.50L501.70-13.50L533.20-13.50L533.20 0Z",
  "x": 3.3,
  "top": -75.7,
  "w": 529.9,
  "bottom": 1.2,
  "cx": 268.25
};
const MARK = {
  "d": "M33.70 1.20L33.70 1.20Q26.70 1.20 20.55-1.35Q14.40-3.90 9.95-8.60Q5.50-13.30 3.30-19.70L3.30-19.70L16-25.40Q18.80-19.30 23.75-15.80Q28.70-12.30 34.70-12.30L34.70-12.30Q37.90-12.30 40.20-13.30Q42.50-14.30 43.80-16.05Q45.10-17.80 45.10-20.20L45.10-20.20Q45.10-22.80 43.50-24.65Q41.90-26.50 38.50-27.60L38.50-27.60L23.90-32.40Q15-35.30 10.50-40.65Q6-46 6-53.50L6-53.50Q6-60.10 9.25-65.10Q12.50-70.10 18.35-72.90Q24.20-75.70 31.80-75.70L31.80-75.70Q38.50-75.70 44.20-73.40Q49.90-71.10 54.05-66.90Q58.20-62.70 60.30-56.80L60.30-56.80L47.70-51.10Q45.60-56.30 41.40-59.25Q37.20-62.20 31.80-62.20L31.80-62.20Q28.70-62.20 26.30-61.20Q23.90-60.20 22.60-58.35Q21.30-56.50 21.30-54.10L21.30-54.10Q21.30-51.50 23-49.55Q24.70-47.60 28.10-46.50L28.10-46.50L42.40-41.90Q51.40-39 55.85-33.80Q60.30-28.60 60.30-21.10L60.30-21.10Q60.30-14.60 56.90-9.55Q53.50-4.50 47.55-1.65Q41.60 1.20 33.70 1.20Z",
  "x": 3.3,
  "top": -75.7,
  "w": 57,
  "bottom": 1.2,
  "cx": 31.8
};
const GAP = 6.4,
  CAP = 74.5;
function Reflection({
  id
}) {
  return /*#__PURE__*/React.createElement("linearGradient", {
    id: id,
    gradientUnits: "userSpaceOnUse",
    x1: "0",
    y1: "9.2",
    x2: "0",
    y2: "-70.8"
  }, /*#__PURE__*/React.createElement("stop", {
    offset: "0",
    stopColor: "currentColor",
    stopOpacity: ".3"
  }), /*#__PURE__*/React.createElement("stop", {
    offset: "1",
    stopColor: "currentColor",
    stopOpacity: "0"
  }));
}
function Logo({
  variant = 'full',
  height = 40,
  reflection = true,
  tile = 'black',
  title = 'Supergeil',
  className,
  style
}) {
  const id = 'sg-refl-' + React.useId().replace(/:/g, '');
  const base = {
    display: 'block',
    flex: 'none',
    ...style
  };
  if (variant === 'icon') {
    const k = 26 / CAP;
    return /*#__PURE__*/React.createElement("svg", {
      xmlns: "http://www.w3.org/2000/svg",
      viewBox: "0 0 64 64",
      height: height,
      width: height,
      role: "img",
      "aria-label": title,
      className: className,
      style: {
        color: tile === 'black' ? '#FFFFFF' : 'var(--black, #0C0C0E)',
        ...base
      }
    }, /*#__PURE__*/React.createElement("defs", null, /*#__PURE__*/React.createElement(Reflection, {
      id: id
    })), /*#__PURE__*/React.createElement("rect", {
      width: "64",
      height: "64",
      rx: "14",
      fill: tile === 'acid' ? 'var(--accent, #D2F94A)' : tile === 'white' ? '#FFFFFF' : 'var(--black, #0C0C0E)'
    }), /*#__PURE__*/React.createElement("g", {
      transform: 'translate(' + (32 - k * MARK.cx) + ' 34) scale(' + k + ')'
    }, /*#__PURE__*/React.createElement("path", {
      fill: "currentColor",
      d: MARK.d
    }), /*#__PURE__*/React.createElement("path", {
      fill: 'url(#' + id + ')',
      transform: 'matrix(1 0 0 -1 0 ' + 2 / k + ')',
      d: MARK.d
    })));
  }
  const g = variant === 'mark' ? MARK : WORD;
  const vbH = reflection ? GAP - 2 * g.top : g.bottom - g.top;
  return /*#__PURE__*/React.createElement("svg", {
    xmlns: "http://www.w3.org/2000/svg",
    viewBox: [g.x, g.top, g.w, vbH].join(' '),
    height: height,
    width: height * g.w / vbH,
    role: "img",
    "aria-label": title,
    className: className,
    style: base
  }, reflection && /*#__PURE__*/React.createElement("defs", null, /*#__PURE__*/React.createElement(Reflection, {
    id: id
  })), /*#__PURE__*/React.createElement("path", {
    fill: "currentColor",
    d: g.d
  }), reflection && /*#__PURE__*/React.createElement("path", {
    fill: 'url(#' + id + ')',
    transform: 'matrix(1 0 0 -1 0 ' + GAP + ')',
    d: g.d
  }));
}
Object.assign(__ds_scope, { Logo });
})(); } catch (e) { __ds_ns.__errors.push({ path: "components/core/Logo.jsx", error: String((e && e.message) || e) }); }

// components/core/Spinner.jsx
try { (() => {
function Spinner({
  size = 14,
  tone = 'default',
  label = 'Loading',
  className = '',
  style
}) {
  const cls = ['sg-spinner', tone === 'inverse' && 'sg-spinner--inverse', className].filter(Boolean).join(' ');
  return /*#__PURE__*/React.createElement("span", {
    role: "status",
    "aria-label": label,
    className: cls,
    style: {
      width: size,
      height: size,
      ...style
    }
  });
}
Object.assign(__ds_scope, { Spinner });
})(); } catch (e) { __ds_ns.__errors.push({ path: "components/core/Spinner.jsx", error: String((e && e.message) || e) }); }

// components/core/Button.jsx
try { (() => {
function _extends() { return _extends = Object.assign ? Object.assign.bind() : function (n) { for (var e = 1; e < arguments.length; e++) { var t = arguments[e]; for (var r in t) ({}).hasOwnProperty.call(t, r) && (n[r] = t[r]); } return n; }, _extends.apply(null, arguments); }
function Button({
  variant = 'primary',
  size = 'md',
  icon,
  iconRight,
  loading = false,
  block = false,
  disabled,
  type = 'button',
  className = '',
  children,
  ...rest
}) {
  const cls = ['sg-btn', 'sg-btn--' + variant, size !== 'md' && 'sg-btn--' + size, block && 'sg-btn--block', className].filter(Boolean).join(' ');
  const px = size === 'lg' ? 18 : size === 'sm' ? 14 : 16;
  return /*#__PURE__*/React.createElement("button", _extends({
    type: type,
    className: cls,
    disabled: disabled || loading,
    "aria-busy": loading || undefined
  }, rest), loading ? /*#__PURE__*/React.createElement(__ds_scope.Spinner, {
    size: px - 2,
    tone: variant === 'primary' ? 'inverse' : 'default'
  }) : icon ? /*#__PURE__*/React.createElement(__ds_scope.Icon, {
    name: icon,
    size: px
  }) : null, children != null && /*#__PURE__*/React.createElement("span", null, children), iconRight && !loading ? /*#__PURE__*/React.createElement(__ds_scope.Icon, {
    name: iconRight,
    size: px
  }) : null);
}
Object.assign(__ds_scope, { Button });
})(); } catch (e) { __ds_ns.__errors.push({ path: "components/core/Button.jsx", error: String((e && e.message) || e) }); }

// components/core/TextButton.jsx
try { (() => {
function _extends() { return _extends = Object.assign ? Object.assign.bind() : function (n) { for (var e = 1; e < arguments.length; e++) { var t = arguments[e]; for (var r in t) ({}).hasOwnProperty.call(t, r) && (n[r] = t[r]); } return n; }, _extends.apply(null, arguments); }
function TextButton({
  tone = 'default',
  icon,
  type = 'button',
  className = '',
  children,
  ...rest
}) {
  const cls = ['sg-textbtn', tone === 'quiet' && 'sg-textbtn--quiet', className].filter(Boolean).join(' ');
  return /*#__PURE__*/React.createElement("button", _extends({
    type: type,
    className: cls
  }, rest), icon ? /*#__PURE__*/React.createElement(__ds_scope.Icon, {
    name: icon,
    size: 14
  }) : null, /*#__PURE__*/React.createElement("span", {
    className: "sg-textbtn__label"
  }, children));
}
Object.assign(__ds_scope, { TextButton });
})(); } catch (e) { __ds_ns.__errors.push({ path: "components/core/TextButton.jsx", error: String((e && e.message) || e) }); }

// components/core/Wordmark.jsx
try { (() => {
function _extends() { return _extends = Object.assign ? Object.assign.bind() : function (n) { for (var e = 1; e < arguments.length; e++) { var t = arguments[e]; for (var r in t) ({}).hasOwnProperty.call(t, r) && (n[r] = t[r]); } return n; }, _extends.apply(null, arguments); }
function Wordmark({
  children = 'studio.',
  size,
  as: Tag = 'span',
  className = '',
  style,
  ...rest
}) {
  return /*#__PURE__*/React.createElement(Tag, _extends({
    className: ('sg-wordmark ' + className).trim(),
    style: size ? {
      fontSize: size,
      ...style
    } : style
  }, rest), children);
}
Object.assign(__ds_scope, { Wordmark });
})(); } catch (e) { __ds_ns.__errors.push({ path: "components/core/Wordmark.jsx", error: String((e && e.message) || e) }); }

// components/mirror/PipPreview.jsx
try { (() => {
function PipPreview({
  stream,
  label = 'Live',
  message = 'Waiting for camera',
  onClose,
  width = 96,
  mirrored = true,
  className = '',
  style,
  children
}) {
  const video = React.useRef(null);
  React.useEffect(() => {
    const v = video.current;
    if (!v || !stream) return undefined;
    v.srcObject = stream;
    const p = v.play();
    if (p && p.catch) p.catch(() => {});
    return () => {
      v.srcObject = null;
    };
  }, [stream]);
  return /*#__PURE__*/React.createElement("div", {
    className: ('sg-pip ' + className).trim(),
    style: {
      width,
      ...style
    }
  }, children || (stream ? /*#__PURE__*/React.createElement("video", {
    ref: video,
    className: 'sg-pip__media' + (mirrored ? ' sg-pip__media--mirrored' : ''),
    muted: true,
    playsInline: true,
    autoPlay: true
  }) : /*#__PURE__*/React.createElement("span", {
    className: "sg-pip__empty"
  }, message)), label ? /*#__PURE__*/React.createElement("span", {
    className: "sg-pip__live"
  }, /*#__PURE__*/React.createElement("span", {
    className: "sg-dot"
  }), label) : null, onClose ? /*#__PURE__*/React.createElement(__ds_scope.IconButton, {
    icon: "x",
    label: "Stop live movement",
    variant: "chrome",
    size: "xs",
    className: "sg-pip__close",
    onClick: onClose
  }) : null);
}
Object.assign(__ds_scope, { PipPreview });
})(); } catch (e) { __ds_ns.__errors.push({ path: "components/mirror/PipPreview.jsx", error: String((e && e.message) || e) }); }

// components/mirror/StatusCaption.jsx
try { (() => {
function _extends() { return _extends = Object.assign ? Object.assign.bind() : function (n) { for (var e = 1; e < arguments.length; e++) { var t = arguments[e]; for (var r in t) ({}).hasOwnProperty.call(t, r) && (n[r] = t[r]); } return n; }, _extends.apply(null, arguments); }
function StatusCaption({
  shimmer = false,
  dot = false,
  spinner = false,
  pill = false,
  tone = 'secondary',
  className = '',
  children,
  ...rest
}) {
  const cls = ['sg-status', shimmer && 'sg-status--shimmer', pill && 'sg-status--pill', tone === 'primary' && 'sg-status--primary', className].filter(Boolean).join(' ');
  return /*#__PURE__*/React.createElement("span", _extends({
    role: "status",
    className: cls
  }, rest), dot ? /*#__PURE__*/React.createElement("span", {
    className: "sg-dot"
  }) : null, spinner ? /*#__PURE__*/React.createElement(__ds_scope.Spinner, {
    size: 10
  }) : null, /*#__PURE__*/React.createElement("span", {
    className: "sg-status__text"
  }, children));
}
Object.assign(__ds_scope, { StatusCaption });
})(); } catch (e) { __ds_ns.__errors.push({ path: "components/mirror/StatusCaption.jsx", error: String((e && e.message) || e) }); }

// components/mirror/MirrorViewport.jsx
try { (() => {
function _extends() { return _extends = Object.assign ? Object.assign.bind() : function (n) { for (var e = 1; e < arguments.length; e++) { var t = arguments[e]; for (var r in t) ({}).hasOwnProperty.call(t, r) && (n[r] = t[r]); } return n; }, _extends.apply(null, arguments); }
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const IMG_RE = /\.(png|jpe?g|webp|avif|gif|svg)(\?|#|$)/i;
const DEFAULT_STATUS = ['Reconstructing face', 'Calibrating body'];
const hasFiles = e => !!e.dataTransfer && Array.prototype.indexOf.call(e.dataTransfer.types || [], 'Files') !== -1;
function MirrorViewport({
  baseAvatarUrl,
  equippedGarments = [],
  isFitting = false,
  livePose = null,
  isBuilding = false,
  buildStatus = DEFAULT_STATUS,
  buildStep = 0,
  buildEta = '<60s',
  mood = 'street',
  renderAvatar,
  onDropFiles,
  dropLabel = 'Drop it here',
  fittingLabel = 'Fitting\u2026',
  minZoom = 1,
  maxZoom = 3,
  vignette = true,
  className = '',
  style,
  children
}) {
  const rootRef = React.useRef(null);
  const gestureRef = React.useRef(null);
  const pointers = React.useRef(new Map());
  const pinch = React.useRef(0);
  const dragDepth = React.useRef(0);
  const [view, setView] = React.useState({
    rotation: 0,
    zoom: 1,
    x: 0,
    y: 0
  });
  const [dragging, setDragging] = React.useState(false);
  const [dropping, setDropping] = React.useState(false);

  // Zoom about the pointer so the detail under the cursor stays put.
  const zoomAt = React.useCallback((factor, cx, cy) => {
    const el = rootRef.current;
    if (!el) return;
    const r = el.getBoundingClientRect();
    setView(v => {
      const zoom = clamp(v.zoom * factor, minZoom, maxZoom);
      const k = zoom / v.zoom,
        lim = (zoom - 1) / 2;
      const px = cx - r.left - r.width / 2,
        py = cy - r.top - r.height / 2;
      return {
        ...v,
        zoom,
        x: clamp(px - (px - v.x) * k, -lim * r.width, lim * r.width),
        y: clamp(py - (py - v.y) * k, -lim * r.height, lim * r.height)
      };
    });
  }, [minZoom, maxZoom]);
  React.useEffect(() => {
    const el = gestureRef.current;
    if (!el) return undefined;
    const onWheel = e => {
      e.preventDefault();
      zoomAt(Math.exp(-e.deltaY * (e.ctrlKey ? 0.01 : 0.0015)), e.clientX, e.clientY);
    };
    el.addEventListener('wheel', onWheel, {
      passive: false
    });
    return () => el.removeEventListener('wheel', onWheel);
  }, [zoomAt]);
  const onPointerDown = e => {
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch (err) {/* synthetic pointers */}
    pointers.current.set(e.pointerId, {
      x: e.clientX,
      y: e.clientY
    });
    if (pointers.current.size === 2) {
      const p = Array.from(pointers.current.values());
      pinch.current = Math.hypot(p[0].x - p[1].x, p[0].y - p[1].y);
    }
    setDragging(true);
  };
  const onPointerMove = e => {
    const last = pointers.current.get(e.pointerId);
    if (!last) return;
    const dx = e.clientX - last.x,
      dy = e.clientY - last.y;
    pointers.current.set(e.pointerId, {
      x: e.clientX,
      y: e.clientY
    });
    if (pointers.current.size >= 2) {
      const p = Array.from(pointers.current.values());
      const d = Math.hypot(p[0].x - p[1].x, p[0].y - p[1].y);
      if (pinch.current) zoomAt(d / pinch.current, (p[0].x + p[1].x) / 2, (p[0].y + p[1].y) / 2);
      pinch.current = d;
      return;
    }
    const h = rootRef.current ? rootRef.current.getBoundingClientRect().height : 0;
    setView(v => {
      const lim = (v.zoom - 1) / 2 * h;
      return {
        ...v,
        rotation: v.rotation + dx * 0.45,
        y: clamp(v.y + dy, -lim, lim)
      };
    });
  };
  const onPointerUp = e => {
    pointers.current.delete(e.pointerId);
    if (pointers.current.size < 2) pinch.current = 0;
    if (!pointers.current.size) setDragging(false);
  };
  const drop = onDropFiles ? {
    onDragEnter: e => {
      if (!hasFiles(e)) return;
      e.preventDefault();
      dragDepth.current += 1;
      setDropping(true);
    },
    onDragOver: e => {
      if (hasFiles(e)) e.preventDefault();
    },
    onDragLeave: e => {
      if (!hasFiles(e)) return;
      dragDepth.current = Math.max(0, dragDepth.current - 1);
      if (!dragDepth.current) setDropping(false);
    },
    onDrop: e => {
      if (!hasFiles(e)) return;
      e.preventDefault();
      dragDepth.current = 0;
      setDropping(false);
      const files = Array.from(e.dataTransfer.files).filter(f => f.type.indexOf('image/') === 0);
      if (files.length) onDropFiles(files);
    }
  } : {};
  const ctx = {
    baseAvatarUrl,
    equippedGarments,
    isFitting,
    livePose,
    rotation: view.rotation,
    zoom: view.zoom
  };
  let avatar;
  if (renderAvatar) avatar = /*#__PURE__*/React.createElement("div", {
    className: "sg-mirror__fill"
  }, renderAvatar(ctx));else if (baseAvatarUrl && IMG_RE.test(baseAvatarUrl)) avatar = /*#__PURE__*/React.createElement(React.Fragment, null, /*#__PURE__*/React.createElement("div", {
    className: "sg-mirror__floor"
  }), /*#__PURE__*/React.createElement("img", {
    className: "sg-mirror__img",
    src: baseAvatarUrl,
    alt: "",
    draggable: false
  }));else avatar = /*#__PURE__*/React.createElement("div", {
    className: "sg-mirror__placeholder"
  }, /*#__PURE__*/React.createElement("span", null, "Avatar viewport"), /*#__PURE__*/React.createElement("small", null, "Pass renderAvatar to mount a .glb viewer"));
  const cls = ['sg-mirror', isFitting && !isBuilding && 'sg-mirror--fitting', isBuilding && 'sg-mirror--building', dragging && 'sg-mirror--dragging', className].filter(Boolean).join(' ');
  return /*#__PURE__*/React.createElement("div", _extends({
    ref: rootRef,
    className: cls,
    style: style,
    "data-mood": mood
  }, drop), /*#__PURE__*/React.createElement("div", {
    className: "sg-mirror__spot"
  }), /*#__PURE__*/React.createElement("div", {
    className: "sg-mirror__avatar",
    style: {
      transform: 'translate(' + view.x + 'px,' + view.y + 'px) scale(' + view.zoom + ')'
    }
  }, avatar), /*#__PURE__*/React.createElement("div", {
    className: "sg-mirror__sheen"
  }), vignette ? /*#__PURE__*/React.createElement("div", {
    className: "sg-mirror__vignette"
  }) : null, /*#__PURE__*/React.createElement("div", {
    ref: gestureRef,
    className: "sg-mirror__gesture",
    onPointerDown: onPointerDown,
    onPointerMove: onPointerMove,
    onPointerUp: onPointerUp,
    onPointerCancel: onPointerUp,
    onDoubleClick: () => setView(v => ({
      ...v,
      zoom: 1,
      x: 0,
      y: 0
    }))
  }), isBuilding ? /*#__PURE__*/React.createElement("div", {
    className: "sg-mirror__build"
  }, buildStatus.map((line, i) => /*#__PURE__*/React.createElement(__ds_scope.StatusCaption, {
    key: line,
    shimmer: i === buildStep,
    tone: i < buildStep ? 'primary' : 'secondary'
  }, line)), buildEta ? /*#__PURE__*/React.createElement("span", {
    className: "sg-eyebrow sg-mirror__eta"
  }, buildEta) : null) : null, isFitting && !isBuilding ? /*#__PURE__*/React.createElement(__ds_scope.StatusCaption, {
    shimmer: true,
    className: "sg-mirror__fitting"
  }, fittingLabel) : null, children, dropping ? /*#__PURE__*/React.createElement("div", {
    className: "sg-mirror__drop"
  }, dropLabel) : null);
}
Object.assign(__ds_scope, { MirrorViewport });
})(); } catch (e) { __ds_ns.__errors.push({ path: "components/mirror/MirrorViewport.jsx", error: String((e && e.message) || e) }); }

// components/overlay/BackdropPicker.jsx
try { (() => {
function _extends() { return _extends = Object.assign ? Object.assign.bind() : function (n) { for (var e = 1; e < arguments.length; e++) { var t = arguments[e]; for (var r in t) ({}).hasOwnProperty.call(t, r) && (n[r] = t[r]); } return n; }, _extends.apply(null, arguments); }
const SETS = [{
  value: 'street',
  label: 'Street'
}, {
  value: 'club',
  label: 'Club'
}, {
  value: 'gala',
  label: 'Gala'
}];
function BackdropPicker({
  value,
  onChange,
  size = 'sm',
  options = SETS,
  className = '',
  ...rest
}) {
  return /*#__PURE__*/React.createElement("div", _extends({
    role: "radiogroup",
    "aria-label": "Backdrop",
    className: ['sg-backdrops', 'sg-backdrops--' + size, className].filter(Boolean).join(' ')
  }, rest), options.map(o => {
    const on = o.value === value;
    return /*#__PURE__*/React.createElement("button", {
      key: o.value,
      type: "button",
      role: "radio",
      "aria-checked": on,
      "aria-label": o.label,
      title: o.label,
      className: "sg-backdrop",
      onClick: () => {
        if (onChange) onChange(o.value);
      }
    }, /*#__PURE__*/React.createElement("span", {
      className: "sg-backdrop__paper",
      "data-mood": o.value
    }, on && size !== 'xs' ? /*#__PURE__*/React.createElement("span", {
      className: "sg-backdrop__check"
    }, /*#__PURE__*/React.createElement(__ds_scope.Icon, {
      name: "check",
      size: size === 'lg' ? 12 : 10,
      strokeWidth: 3
    })) : null), /*#__PURE__*/React.createElement("span", {
      className: "sg-backdrop__name"
    }, o.label));
  }));
}
Object.assign(__ds_scope, { BackdropPicker });
})(); } catch (e) { __ds_ns.__errors.push({ path: "components/overlay/BackdropPicker.jsx", error: String((e && e.message) || e) }); }

// components/overlay/Sheet.jsx
try { (() => {
function Sheet({
  open = true,
  onClose,
  title,
  description,
  variant = 'center',
  footer,
  fixed = false,
  width,
  closeLabel = 'Close',
  className = '',
  children
}) {
  React.useEffect(() => {
    if (!open || !onClose) return undefined;
    const onKey = e => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);
  if (!open) return null;
  const drawer = variant === 'drawer';
  return /*#__PURE__*/React.createElement("div", {
    className: ['sg-scrim', drawer && 'sg-scrim--drawer', fixed && 'sg-scrim--fixed'].filter(Boolean).join(' '),
    onMouseDown: e => {
      if (e.target === e.currentTarget && onClose) onClose();
    }
  }, /*#__PURE__*/React.createElement("section", {
    role: "dialog",
    "aria-modal": "true",
    "aria-label": typeof title === 'string' ? title : undefined,
    className: ['sg-sheet', drawer && 'sg-sheet--drawer', className].filter(Boolean).join(' '),
    style: width ? {
      maxWidth: width
    } : undefined
  }, title || onClose ? /*#__PURE__*/React.createElement("header", {
    className: "sg-sheet__head"
  }, /*#__PURE__*/React.createElement("div", null, title ? /*#__PURE__*/React.createElement("h2", {
    className: "sg-sheet__title"
  }, title) : null, description ? /*#__PURE__*/React.createElement("p", {
    className: "sg-sheet__desc"
  }, description) : null), onClose ? /*#__PURE__*/React.createElement(__ds_scope.IconButton, {
    icon: "x",
    label: closeLabel,
    variant: "ghost",
    size: "sm",
    className: "sg-sheet__close",
    onClick: onClose
  }) : null) : null, children, footer ? /*#__PURE__*/React.createElement("footer", {
    className: "sg-sheet__foot"
  }, footer) : null));
}
Object.assign(__ds_scope, { Sheet });
})(); } catch (e) { __ds_ns.__errors.push({ path: "components/overlay/Sheet.jsx", error: String((e && e.message) || e) }); }

// components/overlay/UploadSlot.jsx
try { (() => {
function UploadSlot({
  label,
  hint,
  icon = 'image-plus',
  value,
  onChange,
  accept = 'image/*',
  shape = 'portrait',
  disabled = false,
  className = '',
  style
}) {
  const input = React.useRef(null);
  const [drag, setDrag] = React.useState(false);
  const pick = file => {
    if (file && onChange) onChange(file, URL.createObjectURL(file));
  };
  const open = () => {
    if (input.current) input.current.click();
  };
  const cls = ['sg-slot', shape === 'wide' && 'sg-slot--wide', value && 'sg-slot--filled', drag && 'sg-slot--drag', disabled && 'sg-slot--disabled', className].filter(Boolean).join(' ');
  return /*#__PURE__*/React.createElement("div", {
    role: "button",
    tabIndex: disabled ? -1 : 0,
    "aria-label": label,
    className: cls,
    style: style,
    onClick: open,
    onKeyDown: e => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        open();
      }
    },
    onDragOver: e => {
      e.preventDefault();
      e.stopPropagation();
      setDrag(true);
    },
    onDragLeave: () => setDrag(false),
    onDrop: e => {
      e.preventDefault();
      e.stopPropagation();
      setDrag(false);
      pick(e.dataTransfer.files[0]);
    }
  }, /*#__PURE__*/React.createElement("input", {
    ref: input,
    type: "file",
    accept: accept,
    hidden: true,
    onChange: e => {
      pick(e.target.files[0]);
      e.target.value = '';
    }
  }), value ? /*#__PURE__*/React.createElement("img", {
    className: "sg-slot__img",
    src: value,
    alt: ""
  }) : /*#__PURE__*/React.createElement(__ds_scope.Icon, {
    name: icon,
    size: 18
  }), /*#__PURE__*/React.createElement("span", {
    className: 'sg-slot__label' + (value ? ' sg-slot__label--over' : '')
  }, label), !value && hint ? /*#__PURE__*/React.createElement("span", {
    className: "sg-slot__hint"
  }, hint) : null, value && onChange ? /*#__PURE__*/React.createElement(__ds_scope.IconButton, {
    icon: "x",
    label: 'Remove ' + label,
    variant: "chrome",
    size: "xs",
    className: "sg-slot__clear",
    onClick: e => {
      e.stopPropagation();
      onChange(null, null);
    }
  }) : null);
}
Object.assign(__ds_scope, { UploadSlot });
})(); } catch (e) { __ds_ns.__errors.push({ path: "components/overlay/UploadSlot.jsx", error: String((e && e.message) || e) }); }

// components/wardrobe/Dock.jsx
try { (() => {
function _extends() { return _extends = Object.assign ? Object.assign.bind() : function (n) { for (var e = 1; e < arguments.length; e++) { var t = arguments[e]; for (var r in t) ({}).hasOwnProperty.call(t, r) && (n[r] = t[r]); } return n; }, _extends.apply(null, arguments); }
function Dock({
  header,
  footer,
  orientation = 'horizontal',
  className = '',
  children,
  ...rest
}) {
  const cls = ['sg-dock', orientation === 'vertical' && 'sg-dock--vertical', className].filter(Boolean).join(' ');
  return /*#__PURE__*/React.createElement("div", _extends({
    className: cls
  }, rest), header ? /*#__PURE__*/React.createElement("div", {
    className: "sg-dock__head"
  }, header) : null, /*#__PURE__*/React.createElement("div", {
    className: "sg-dock__row"
  }, children), footer ? /*#__PURE__*/React.createElement("div", {
    className: "sg-dock__foot"
  }, footer) : null);
}
Object.assign(__ds_scope, { Dock });
})(); } catch (e) { __ds_ns.__errors.push({ path: "components/wardrobe/Dock.jsx", error: String((e && e.message) || e) }); }

// components/wardrobe/FilterTabs.jsx
try { (() => {
function _extends() { return _extends = Object.assign ? Object.assign.bind() : function (n) { for (var e = 1; e < arguments.length; e++) { var t = arguments[e]; for (var r in t) ({}).hasOwnProperty.call(t, r) && (n[r] = t[r]); } return n; }, _extends.apply(null, arguments); }
function FilterTabs({
  options = [],
  value,
  onChange,
  className = '',
  ...rest
}) {
  return /*#__PURE__*/React.createElement("div", _extends({
    role: "tablist",
    className: ('sg-filters ' + className).trim()
  }, rest), options.map(o => {
    const v = typeof o === 'string' ? o : o.value;
    const label = typeof o === 'string' ? o : o.label;
    return /*#__PURE__*/React.createElement("button", {
      key: v,
      type: "button",
      role: "tab",
      "aria-selected": v === value,
      className: "sg-filter",
      onClick: () => {
        if (onChange) onChange(v);
      }
    }, label);
  }));
}
Object.assign(__ds_scope, { FilterTabs });
})(); } catch (e) { __ds_ns.__errors.push({ path: "components/wardrobe/FilterTabs.jsx", error: String((e && e.message) || e) }); }

// components/wardrobe/GarmentRail.jsx
try { (() => {
function _extends() { return _extends = Object.assign ? Object.assign.bind() : function (n) { for (var e = 1; e < arguments.length; e++) { var t = arguments[e]; for (var r in t) ({}).hasOwnProperty.call(t, r) && (n[r] = t[r]); } return n; }, _extends.apply(null, arguments); }
function GarmentRail({
  orientation = 'horizontal',
  emptyLabel = 'Your wardrobe is empty',
  className = '',
  children,
  ...rest
}) {
  const vertical = orientation === 'vertical';
  const onWheel = e => {
    if (!vertical && Math.abs(e.deltaY) > Math.abs(e.deltaX)) e.currentTarget.scrollLeft += e.deltaY;
  };
  const empty = React.Children.toArray(children).length === 0;
  const cls = ['sg-rail', vertical && 'sg-rail--vertical', className].filter(Boolean).join(' ');
  return /*#__PURE__*/React.createElement("div", _extends({
    role: "listbox",
    "aria-orientation": orientation,
    "aria-multiselectable": "true",
    className: cls,
    onWheel: onWheel
  }, rest), empty ? /*#__PURE__*/React.createElement("span", {
    className: "sg-rail__empty"
  }, emptyLabel) : children);
}
Object.assign(__ds_scope, { GarmentRail });
})(); } catch (e) { __ds_ns.__errors.push({ path: "components/wardrobe/GarmentRail.jsx", error: String((e && e.message) || e) }); }

// components/wardrobe/GarmentTile.jsx
try { (() => {
function GarmentTile({
  src,
  name,
  swatch,
  state = 'ready',
  equipped = false,
  onToggle,
  onRemove,
  size,
  className = '',
  style
}) {
  const processing = state === 'processing';
  const cls = ['sg-tile', equipped && !processing && 'sg-tile--equipped', processing && 'sg-tile--processing', className].filter(Boolean).join(' ');
  const act = () => {
    if (!processing && onToggle) onToggle();
  };
  return /*#__PURE__*/React.createElement("div", {
    role: "option",
    tabIndex: 0,
    "aria-selected": equipped && !processing,
    "aria-busy": processing || undefined,
    "aria-label": name,
    title: name,
    className: cls,
    style: size ? {
      width: size,
      height: size,
      ...style
    } : style,
    onClick: act,
    onKeyDown: e => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        act();
      }
    }
  }, src ? /*#__PURE__*/React.createElement("img", {
    className: "sg-tile__img",
    src: src,
    alt: "",
    draggable: false
  }) : /*#__PURE__*/React.createElement("span", {
    className: "sg-tile__ph",
    style: {
      '--sw': swatch
    }
  }), processing ? /*#__PURE__*/React.createElement(__ds_scope.Spinner, {
    size: 10,
    className: "sg-tile__spin",
    label: "Processing"
  }) : null, equipped && !processing ? /*#__PURE__*/React.createElement("span", {
    className: "sg-tile__check"
  }, /*#__PURE__*/React.createElement(__ds_scope.Icon, {
    name: "check",
    size: 10,
    strokeWidth: 2.5
  })) : null, onRemove && !processing ? /*#__PURE__*/React.createElement("button", {
    type: "button",
    className: "sg-tile__remove",
    "aria-label": 'Remove ' + (name || 'garment'),
    onClick: e => {
      e.stopPropagation();
      onRemove();
    }
  }, /*#__PURE__*/React.createElement(__ds_scope.Icon, {
    name: "x",
    size: 9,
    strokeWidth: 2.5
  })) : null);
}
Object.assign(__ds_scope, { GarmentTile });
})(); } catch (e) { __ds_ns.__errors.push({ path: "components/wardrobe/GarmentTile.jsx", error: String((e && e.message) || e) }); }

// tailwind.preset.js
try { (() => {
// Tailwind preset for the production stack (React + TypeScript + Tailwind).
// Every value points at a CSS custom property from styles.css, so the tokens stay the single source of truth.
// Usage: import './styles.css' once, then in tailwind.config: presets: [require('./tailwind.preset.js')]
// Ink, line, tint and solid are context tokens: they resolve per surface (data-mood paper, or .sg-chrome).
module.exports = {
  theme: {
    extend: {
      colors: {
        void: 'var(--bg-void)',
        paper: {
          DEFAULT: 'var(--paper)',
          light: 'var(--paper-light)',
          shade: 'var(--paper-shade)'
        },
        chrome: {
          DEFAULT: 'var(--chrome)',
          raised: 'var(--chrome-raised)',
          ink: 'var(--chrome-ink)',
          'ink-2': 'var(--chrome-ink-2)',
          'ink-3': 'var(--chrome-ink-3)',
          line: 'var(--chrome-line)'
        },
        accent: {
          DEFAULT: 'var(--accent)',
          hover: 'var(--accent-hover)',
          ink: 'var(--accent-ink)'
        },
        tile: {
          DEFAULT: 'var(--tile)',
          hover: 'var(--tile-hover)'
        },
        ink: {
          DEFAULT: 'var(--text-primary)',
          secondary: 'var(--text-secondary)',
          tertiary: 'var(--text-tertiary)'
        },
        line: {
          DEFAULT: 'var(--line)',
          strong: 'var(--line-strong)',
          focus: 'var(--line-focus)'
        },
        tint: {
          1: 'var(--tint-1)',
          2: 'var(--tint-2)',
          3: 'var(--tint-3)'
        },
        solid: {
          DEFAULT: 'var(--solid)',
          hover: 'var(--solid-hover)',
          ink: 'var(--solid-ink)'
        },
        acid: {
          300: 'var(--acid-300)',
          400: 'var(--acid-400)',
          500: 'var(--acid-500)'
        },
        violet: {
          300: 'var(--violet-300)',
          400: 'var(--violet-400)',
          500: 'var(--violet-500)'
        },
        bone: {
          100: 'var(--bone-100)',
          200: 'var(--bone-200)',
          300: 'var(--bone-300)'
        },
        black: 'var(--black)',
        white: 'var(--white)',
        error: 'var(--signal-error)',
        live: 'var(--signal-live)'
      },
      fontFamily: {
        sans: ['var(--font-sans)']
      },
      fontSize: {
        '2xs': ['var(--text-2xs)', '1.3'],
        xs: ['var(--text-xs)', '1.2'],
        sm: ['var(--text-sm)', '1.4'],
        base: ['var(--text-md)', '1.5'],
        lg: ['var(--text-lg)', '1.3'],
        xl: ['var(--text-xl)', '1.15'],
        '2xl': ['var(--text-2xl)', '1.1'],
        display: ['var(--text-display)', '1']
      },
      letterSpacing: {
        tight: 'var(--tracking-tight)',
        wordmark: 'var(--tracking-wordmark)'
      },
      borderRadius: {
        xs: 'var(--radius-xs)',
        sm: 'var(--radius-sm)',
        md: 'var(--radius-md)',
        lg: 'var(--radius-lg)',
        xl: 'var(--radius-xl)',
        pill: 'var(--radius-pill)'
      },
      boxShadow: {
        pip: 'var(--shadow-pip)',
        dock: 'var(--shadow-dock)',
        sheet: 'var(--shadow-sheet)',
        mirror: 'var(--shadow-mirror)',
        cutout: 'var(--shadow-cutout)'
      },
      backdropBlur: {
        scrim: 'var(--blur-scrim)'
      },
      backgroundImage: {
        spotlight: 'var(--studio-spotlight)',
        floor: 'var(--studio-floor)',
        'floor-shadow': 'var(--floor-shadow)'
      },
      transitionTimingFunction: {
        out: 'var(--ease-out)',
        'in-out': 'var(--ease-in-out)',
        pop: 'var(--ease-pop)'
      },
      transitionDuration: {
        fast: 'var(--dur-fast)',
        base: 'var(--dur-base)',
        slow: 'var(--dur-slow)',
        fade: 'var(--dur-fade)'
      },
      aspectRatio: {
        mirror: '9 / 16'
      },
      spacing: {
        tile: 'var(--size-tile)',
        gutter: 'var(--mirror-gutter)'
      }
    }
  }
};
})(); } catch (e) { __ds_ns.__errors.push({ path: "tailwind.preset.js", error: String((e && e.message) || e) }); }

// ui_kits/mirror/AccountSheet.jsx
try { (() => {
// Account sheet for a signed-in user: who they are and the way out.
// Signing in and registering happen in the neutral wizard (Onboarding.jsx); the backdrop is switched on the mirror.
function AccountSheet({
  session,
  onClose,
  onSignOut
}) {
  const {
    Sheet,
    Button
  } = window.SupergeilDesignSystem_a3156e;
  return /*#__PURE__*/React.createElement(Sheet, {
    title: "Account",
    description: 'Signed in as ' + session.email,
    onClose: onClose,
    footer: /*#__PURE__*/React.createElement(Button, {
      variant: "outline",
      block: true,
      onClick: onSignOut
    }, "Sign out")
  });
}
Object.assign(window, {
  AccountSheet
});
})(); } catch (e) { __ds_ns.__errors.push({ path: "ui_kits/mirror/AccountSheet.jsx", error: String((e && e.message) || e) }); }

// ui_kits/mirror/App.jsx
try { (() => {
function _extends() { return _extends = Object.assign ? Object.assign.bind() : function (n) { for (var e = 1; e < arguments.length; e++) { var t = arguments[e]; for (var r in t) ({}).hasOwnProperty.call(t, r) && (n[r] = t[r]); } return n; }, _extends.apply(null, arguments); }
// The whole product is one screen. Registration is a neutral takeover; everything else is a sheet over the mirror.

// portrait: dock spans the lower edge. landscape: dock centred on the lower edge. side: short landscape, dock on the right edge.
function useKitLayout(ref) {
  const [layout, setLayout] = React.useState('landscape');
  React.useEffect(() => {
    const el = ref.current;
    const calc = () => {
      const w = el.clientWidth,
        h = el.clientHeight;
      if (w && h) setLayout(w / h < 0.8 ? 'portrait' : h < 560 ? 'side' : 'landscape');
    };
    const ro = new ResizeObserver(calc);
    ro.observe(el);
    calc();
    return () => ro.disconnect();
  }, []);
  return layout;
}
function App() {
  const {
    MirrorViewport,
    PipPreview,
    IconButton,
    BackdropPicker
  } = window.SupergeilDesignSystem_a3156e;
  const api = window.SupergeilAPI;
  const [tweaks, setTweak] = useTweaks(window.SG_TWEAK_DEFAULTS);
  const stage = React.useRef(null);
  const stack = React.useRef(null);
  const liveRef = React.useRef({});
  const layout = useKitLayout(stage);
  const side = layout === 'side';
  const [view, setView] = React.useState(window.SG_START || tweaks.start);
  const [session, setSession] = React.useState({
    demo: true
  });
  const [mood, setMood] = React.useState('street');
  const [garments, setGarments] = React.useState(() => window.SG_DEMO_WARDROBE.map(g => ({
    ...g,
    status: 'ready'
  })));
  const [equipped, setEquipped] = React.useState({
    tops: 'g-knit',
    outerwear: null,
    bottoms: 'g-trouser'
  });
  const [filter, setFilter] = React.useState('all');
  const [fitting, setFitting] = React.useState(0);
  const [sheet, setSheet] = React.useState(null);
  const [building, setBuilding] = React.useState(-1);
  const [live, setLive] = React.useState(null);
  const [pose, setPose] = React.useState(null);
  const [inset, setInset] = React.useState({
    bottom: 196,
    right: 0
  });
  React.useEffect(() => {
    if (!window.SG_START) setView(tweaks.start);
  }, [tweaks.start]);

  // The avatar is framed in whatever the dock leaves free: above it, or to its left in the side layout.
  React.useEffect(() => {
    const el = stack.current;
    const measure = () => setInset(side ? {
      bottom: 20,
      right: el.offsetWidth + 24
    } : {
      bottom: el.offsetHeight + 24,
      right: 0
    });
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    measure();
    return () => ro.disconnect();
  }, [side]);
  const worn = React.useMemo(() => ['bottoms', 'tops', 'outerwear'].map(c => garments.find(g => g.id === equipped[c])).filter(Boolean), [garments, equipped]);
  const toggle = g => {
    const on = equipped[g.category] === g.id;
    setEquipped(e => ({
      ...e,
      [g.category]: on ? null : g.id
    }));
    if (on) return;
    setFitting(n => n + 1);
    api.equipGarment(g.id, true).then(() => setFitting(n => n - 1));
  };
  const remove = g => {
    setGarments(list => list.filter(x => x.id !== g.id));
    setEquipped(e => e[g.category] === g.id ? {
      ...e,
      [g.category]: null
    } : e);
  };
  const addFiles = files => {
    const images = Array.from(files).filter(f => f.type.indexOf('image/') === 0).slice(0, 20);
    if (!images.length) return;
    const stamp = Date.now();
    const items = images.map((file, i) => ({
      id: 'u' + stamp + '-' + i,
      file,
      name: file.name.replace(/\.[^.]+$/, ''),
      previewUrl: URL.createObjectURL(file)
    }));
    setGarments(list => items.map(it => ({
      id: it.id,
      name: it.name,
      category: api.guessCategory(it.name),
      src: it.previewUrl,
      status: 'processing'
    })).concat(list));
    setFilter('all');
    api.batchUploadClothes(items, (id, res) => setGarments(list => list.map(x => x.id === id ? {
      ...x,
      ...res,
      status: 'ready'
    } : x)));
  };
  const stopLive = () => {
    const r = liveRef.current;
    if (r.unsub) r.unsub();
    if (r.stream) r.stream.getTracks().forEach(t => t.stop());
    liveRef.current = {};
    setLive(null);
    setPose(null);
  };
  const toggleLive = async () => {
    if (live) {
      stopLive();
      return;
    }
    const run = {
      unsub: api.subscribeLivePose(setPose)
    };
    liveRef.current = run;
    setLive({
      stream: null,
      error: null
    });
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: {
          facingMode: 'user'
        },
        audio: false
      });
      if (liveRef.current !== run) {
        stream.getTracks().forEach(t => t.stop());
        return;
      }
      run.stream = stream;
      setLive({
        stream,
        error: null
      });
    } catch (e) {
      if (liveRef.current === run) setLive({
        stream: null,
        error: 'No camera found'
      });
    }
  };
  const build = async payload => {
    setSheet(null);
    setBuilding(0);
    await api.uploadFaceAngles(payload.face);
    setBuilding(1);
    await api.uploadBodyPhoto(payload.body);
    setBuilding(-1);
  };
  const floaters = /*#__PURE__*/React.createElement("div", {
    className: 'kit-floaters' + (side ? ' kit-floaters--free' : '')
  }, live ? /*#__PURE__*/React.createElement(PipPreview, {
    stream: live.stream,
    message: live.error || 'Starting camera',
    width: side ? 72 : 96,
    onClose: stopLive
  }) : /*#__PURE__*/React.createElement("span", null), /*#__PURE__*/React.createElement("div", {
    className: "kit-floaters__group"
  }, /*#__PURE__*/React.createElement(BackdropPicker, {
    size: "xs",
    value: mood,
    onChange: setMood
  }), worn.length ? /*#__PURE__*/React.createElement(IconButton, {
    icon: "eraser",
    label: "Clear outfit",
    variant: "chrome",
    size: "sm",
    onClick: () => setEquipped({
      tops: null,
      outerwear: null,
      bottoms: null
    })
  }) : null));
  return /*#__PURE__*/React.createElement("div", {
    className: "kit-stage",
    ref: stage,
    "data-layout": layout,
    style: {
      '--kit-side': inset.right + 'px'
    }
  }, /*#__PURE__*/React.createElement(MirrorViewport, {
    className: "kit-mirror",
    mood: mood,
    style: {
      '--mirror-inset-bottom': inset.bottom + 'px',
      '--mirror-inset-right': inset.right + 'px'
    },
    baseAvatarUrl: "/avatars/demo.glb",
    equippedGarments: worn,
    isFitting: fitting > 0,
    livePose: pose,
    isBuilding: building >= 0,
    buildStep: building,
    renderAvatar: ctx => /*#__PURE__*/React.createElement(MannequinAvatar, _extends({}, ctx, {
      insetTop: side ? 52 : 64,
      insetBottom: inset.bottom,
      insetRight: inset.right
    })),
    onDropFiles: addFiles
  }, /*#__PURE__*/React.createElement(TopBar, {
    signedIn: !!session && !session.demo,
    onEditAvatar: () => setSheet('avatar'),
    onAccount: () => setSheet('account'),
    onRegister: () => setView('wizard')
  }), side ? floaters : null, /*#__PURE__*/React.createElement("div", {
    className: "kit-bottom",
    ref: stack
  }, side ? null : floaters, /*#__PURE__*/React.createElement(WardrobeDock, {
    layout: layout,
    garments: garments,
    equipped: equipped,
    filter: filter,
    onFilter: setFilter,
    onToggle: toggle,
    onRemove: remove,
    onAddFiles: addFiles,
    live: !!live,
    onToggleLive: toggleLive
  })), sheet === 'account' && session && !session.demo ? /*#__PURE__*/React.createElement(AccountSheet, {
    session: session,
    onClose: () => setSheet(null),
    onSignOut: () => {
      setSession({
        demo: true
      });
      setSheet(null);
    }
  }) : null, sheet === 'avatar' ? /*#__PURE__*/React.createElement(EditAvatarSheet, {
    onClose: () => setSheet(null),
    onBuild: build
  }) : null), view === 'wizard' ? /*#__PURE__*/React.createElement(Onboarding, {
    onDemo: () => {
      setSession({
        demo: true
      });
      setView('mirror');
    },
    onDone: r => {
      setSession({
        email: r.account ? r.account.email : 'you@studio.local'
      });
      setMood(r.mood);
      setView('mirror');
      if (r.hasPhotos) build(r.avatar);
    }
  }) : null, /*#__PURE__*/React.createElement(TweaksPanel, null, /*#__PURE__*/React.createElement(TweakSection, {
    label: "Prototype"
  }), /*#__PURE__*/React.createElement(TweakRadio, {
    label: "Start screen",
    value: tweaks.start,
    options: ['mirror', 'wizard'],
    onChange: v => setTweak('start', v)
  })));
}
ReactDOM.createRoot(document.getElementById('root')).render(/*#__PURE__*/React.createElement(App, null));
})(); } catch (e) { __ds_ns.__errors.push({ path: "ui_kits/mirror/App.jsx", error: String((e && e.message) || e) }); }

// ui_kits/mirror/AvatarCapture.jsx
try { (() => {
// Face (three angles, optional webcam capture) and Body (one photo): two decoupled sections.
// Shared by the registration wizard and the Edit avatar sheet. State lives in the parent.
function sgAvatarPayload(face, body) {
  return {
    face: {
      front: face.front && face.front.file,
      left: face.left && face.left.file,
      right: face.right && face.right.file
    },
    body: body && body.file
  };
}
function sgHasPhotos(face, body) {
  return !!(face.front || face.left || face.right || body);
}
function AvatarCapture({
  face,
  setFace,
  body,
  setBody
}) {
  const {
    UploadSlot,
    Eyebrow,
    TextButton,
    Button,
    PipPreview,
    StatusCaption
  } = window.SupergeilDesignSystem_a3156e;
  const [cam, setCam] = React.useState(null);
  const video = React.useRef(null);
  const stream = React.useRef(null);
  const stopTracks = () => {
    if (stream.current) stream.current.getTracks().forEach(t => t.stop());
    stream.current = null;
  };
  React.useEffect(() => stopTracks, []);
  React.useEffect(() => {
    const v = video.current;
    if (!v || !cam || !cam.stream) return;
    v.srcObject = cam.stream;
    const p = v.play();
    if (p && p.catch) p.catch(() => {});
  }, [cam]);
  const toggleCam = async () => {
    if (cam) {
      stopTracks();
      setCam(null);
      return;
    }
    setCam({});
    try {
      const s = await navigator.mediaDevices.getUserMedia({
        video: {
          facingMode: 'user'
        },
        audio: false
      });
      stream.current = s;
      setCam({
        stream: s
      });
    } catch (e) {
      setCam({
        error: 'No camera found'
      });
    }
  };
  const next = window.SG_FACE_SLOTS.find(s => !face[s.key]);
  const capture = () => {
    const v = video.current;
    if (!v || !v.videoWidth || !next) return;
    const c = document.createElement('canvas');
    c.width = v.videoWidth;
    c.height = v.videoHeight;
    const x = c.getContext('2d');
    x.translate(c.width, 0);
    x.scale(-1, 1);
    x.drawImage(v, 0, 0);
    c.toBlob(blob => {
      if (!blob) return;
      setFace(f => ({
        ...f,
        [next.key]: {
          file: new File([blob], next.key + '.jpg', {
            type: 'image/jpeg'
          }),
          url: URL.createObjectURL(blob)
        }
      }));
    }, 'image/jpeg', 0.92);
  };
  return /*#__PURE__*/React.createElement("div", {
    className: "kit-capture-set"
  }, /*#__PURE__*/React.createElement("section", {
    className: "kit-section"
  }, /*#__PURE__*/React.createElement("div", {
    className: "kit-section__head"
  }, /*#__PURE__*/React.createElement(Eyebrow, {
    as: "h3"
  }, "Face"), /*#__PURE__*/React.createElement(TextButton, {
    tone: "quiet",
    icon: "webcam",
    onClick: toggleCam
  }, cam ? 'Stop webcam' : 'Use webcam')), cam ? /*#__PURE__*/React.createElement("div", {
    className: "kit-capture"
  }, /*#__PURE__*/React.createElement(PipPreview, {
    label: "",
    width: 66,
    message: cam.error || 'Starting camera'
  }, cam.stream ? /*#__PURE__*/React.createElement("video", {
    ref: video,
    className: "sg-pip__media sg-pip__media--mirrored",
    muted: true,
    playsInline: true,
    autoPlay: true
  }) : null), cam.error ? /*#__PURE__*/React.createElement(StatusCaption, null, "Upload photos instead") : next ? /*#__PURE__*/React.createElement(Button, {
    variant: "outline",
    size: "sm",
    icon: "camera",
    disabled: !cam.stream,
    onClick: capture
  }, 'Capture ' + next.label.toLowerCase()) : /*#__PURE__*/React.createElement(StatusCaption, null, "All three angles captured")) : null, /*#__PURE__*/React.createElement("div", {
    className: "kit-slots"
  }, window.SG_FACE_SLOTS.map(s => /*#__PURE__*/React.createElement(UploadSlot, {
    key: s.key,
    label: s.label,
    icon: "scan-face",
    value: face[s.key] ? face[s.key].url : null,
    onChange: (file, url) => setFace(f => ({
      ...f,
      [s.key]: file ? {
        file,
        url
      } : null
    }))
  })))), /*#__PURE__*/React.createElement("section", {
    className: "kit-section"
  }, /*#__PURE__*/React.createElement("div", {
    className: "kit-section__head"
  }, /*#__PURE__*/React.createElement(Eyebrow, {
    as: "h3"
  }, "Body")), /*#__PURE__*/React.createElement(UploadSlot, {
    label: "Full-body photo",
    hint: "Standing, arms relaxed",
    icon: "person-standing",
    shape: "wide",
    value: body ? body.url : null,
    onChange: (file, url) => setBody(file ? {
      file,
      url
    } : null)
  })));
}
Object.assign(window, {
  AvatarCapture,
  sgAvatarPayload,
  sgHasPhotos
});
})(); } catch (e) { __ds_ns.__errors.push({ path: "ui_kits/mirror/AvatarCapture.jsx", error: String((e && e.message) || e) }); }

// ui_kits/mirror/EditAvatarSheet.jsx
try { (() => {
// Edit avatar sheet: the shared Face and Body capture under a single Build avatar CTA.
// Submitting closes the sheet; progress shows on the mirror itself.
function EditAvatarSheet({
  onClose,
  onBuild
}) {
  const {
    Sheet,
    Button
  } = window.SupergeilDesignSystem_a3156e;
  const [face, setFace] = React.useState({});
  const [body, setBody] = React.useState(null);
  return /*#__PURE__*/React.createElement(Sheet, {
    title: "Edit avatar",
    description: "Face and body are separate. Update either.",
    onClose: onClose,
    footer: /*#__PURE__*/React.createElement(Button, {
      size: "lg",
      block: true,
      onClick: () => onBuild(sgAvatarPayload(face, body))
    }, "Build avatar")
  }, /*#__PURE__*/React.createElement(AvatarCapture, {
    face: face,
    setFace: setFace,
    body: body,
    setBody: setBody
  }));
}
Object.assign(window, {
  EditAvatarSheet
});
})(); } catch (e) { __ds_ns.__errors.push({ path: "ui_kits/mirror/EditAvatarSheet.jsx", error: String((e && e.message) || e) }); }

// ui_kits/mirror/Mannequin.jsx
try { (() => {
// Placeholder avatar for the mirror: a lathe-turned clay mannequin drawn with three.js (r149, global THREE).
// It exists so rotate, zoom, try-on and live pose all work before the real .glb pipeline does.
// Replace it with a GLB viewer: the props are exactly MirrorViewport's renderAvatar context.
const SG_BODY = {
  torso: [[0.02, 0.84], [0.15, 0.88], [0.175, 0.95], [0.135, 1.08], [0.165, 1.22], [0.185, 1.36], [0.13, 1.44], [0.06, 1.48], [0.05, 1.5]],
  coat: [[0.2, 0.6], [0.205, 0.8], [0.2, 0.95], [0.17, 1.08], [0.195, 1.22], [0.215, 1.36], [0.16, 1.44], [0.085, 1.485]],
  skirt: [[0.21, 0.5], [0.19, 0.8], [0.152, 1.0], [0.145, 1.03]],
  arm: [[0.004, -0.6], [0.028, -0.585], [0.03, -0.54], [0.04, -0.4], [0.038, -0.29], [0.048, -0.14], [0.052, -0.04], [0.045, 0.02], [0.004, 0.045]],
  leg: [[0.004, 0.03], [0.034, 0.05], [0.036, 0.1], [0.058, 0.33], [0.05, 0.47], [0.08, 0.72], [0.092, 0.86], [0.07, 0.93], [0.004, 0.96]]
};
const SG_REST = {
  lean: 0,
  twist: 0,
  armL: 0,
  armR: 0,
  head: 0
};
const SG_HEIGHT = 1.8;
function sgCreateRig(T, el) {
  const renderer = new T.WebGLRenderer({
    antialias: true,
    alpha: true,
    preserveDrawingBuffer: true
  });
  renderer.outputEncoding = T.sRGBEncoding;
  renderer.setClearColor(0x000000, 0);
  const canvas = renderer.domElement;
  canvas.style.cssText = 'display:block;width:100%;height:100%';
  el.appendChild(canvas);
  const scene = new T.Scene();
  const camera = new T.PerspectiveCamera(24, 1, 1, 30);
  scene.add(new T.HemisphereLight(0xfff3e4, 0x2a241f, 0.55));
  const light = (color, intensity, x, y, z) => {
    const l = new T.DirectionalLight(color, intensity);
    l.position.set(x, y, z);
    scene.add(l);
  };
  light(0xffecd8, 0.85, 1.6, 3.2, 3);
  light(0xfff6ea, 0.5, -2.2, 2.4, -2.6);
  light(0xffe8d0, 0.18, -2.6, 1.2, 2);
  const lin = c => new T.Color(c).convertSRGBToLinear();
  const lathe = (pts, o) => {
    o = o || {};
    let p = new T.SplineCurve(pts.map(v => new T.Vector2(v[0], v[1]))).getPoints(64);
    if (o.from != null) p = p.filter(v => v.y >= o.from);
    if (o.to != null) p = p.filter(v => v.y <= o.to);
    return new T.LatheGeometry(p.map(v => new T.Vector2(Math.max(0.003, v.x + (o.grow || 0)), v.y)), 44);
  };
  const add = (geo, mat, parent, fn) => {
    const m = new T.Mesh(geo, mat);
    if (fn) fn(m);
    parent.add(m);
    return m;
  };

  // Body. `upper` pivots at the hips; `up` cancels the offset so children keep world-space heights.
  const skin = new T.MeshStandardMaterial({
    color: lin('#B9ADA0'),
    roughness: 0.72,
    metalness: 0,
    side: T.DoubleSide
  });
  const root = new T.Group();
  scene.add(root);
  const upper = new T.Group();
  upper.position.y = 0.92;
  root.add(upper);
  const up = new T.Group();
  up.position.y = -0.92;
  upper.add(up);
  add(lathe(SG_BODY.torso), skin, up, m => {
    m.scale.z = 0.6;
  });
  add(new T.CylinderGeometry(0.045, 0.052, 0.12, 24), skin, up, m => {
    m.position.y = 1.53;
  });
  const headPivot = new T.Group();
  headPivot.position.y = 1.58;
  up.add(headPivot);
  add(new T.SphereGeometry(0.105, 40, 28), skin, headPivot, m => {
    m.position.y = 0.1;
    m.scale.set(0.9, 1.16, 1);
  });
  const arm = side => {
    const g = new T.Group();
    g.position.set(side * 0.205, 1.385, 0);
    up.add(g);
    add(lathe(SG_BODY.arm), skin, g);
    add(new T.SphereGeometry(0.04, 20, 16), skin, g, m => {
      m.position.y = -0.64;
      m.scale.set(0.55, 1.5, 0.9);
    });
    return g;
  };
  const armL = arm(1),
    armR = arm(-1);
  [-1, 1].forEach(s => {
    add(lathe(SG_BODY.leg), skin, root, m => {
      m.position.x = s * 0.088;
    });
    add(new T.SphereGeometry(0.05, 20, 16), skin, root, m => {
      m.position.set(s * 0.088, 0.03, 0.055);
      m.scale.set(0.85, 0.55, 2.1);
    });
  });

  // Grounded floor shadow
  const sc = document.createElement('canvas');
  sc.width = sc.height = 128;
  const sx = sc.getContext('2d'),
    grd = sx.createRadialGradient(64, 64, 0, 64, 64, 64);
  grd.addColorStop(0, 'rgba(0,0,0,0.55)');
  grd.addColorStop(0.45, 'rgba(0,0,0,0.22)');
  grd.addColorStop(1, 'rgba(0,0,0,0)');
  sx.fillStyle = grd;
  sx.fillRect(0, 0, 128, 128);
  add(new T.PlaneGeometry(1.5, 0.95), new T.MeshBasicMaterial({
    map: new T.CanvasTexture(sc),
    transparent: true,
    depthWrite: false
  }), scene, m => {
    m.rotation.x = -Math.PI / 2;
    m.position.y = 0.001;
  });

  // Garments are fabric-coloured shells turned from the same profiles, one per category.
  function wear(g) {
    const mat = new T.MeshStandardMaterial({
      color: lin(g.color || '#9C958B'),
      roughness: 0.94,
      metalness: 0,
      side: T.DoubleSide,
      transparent: true,
      opacity: 0
    });
    const meshes = [];
    const put = (geo, parent, fn) => meshes.push(add(geo, mat, parent, fn));
    if (g.category === 'bottoms') {
      put(lathe(SG_BODY.torso, {
        from: 0.84,
        to: 1.02,
        grow: 0.011
      }), up, m => {
        m.scale.z = 0.6;
      });
      if (g.cut === 'skirt') put(lathe(SG_BODY.skirt), root, m => {
        m.scale.z = 0.74;
      });else [-1, 1].forEach(s => put(lathe(SG_BODY.leg, {
        from: g.cut === 'short' ? 0.52 : 0.09,
        grow: 0.014
      }), root, m => {
        m.position.x = s * 0.088;
      }));
    } else if (g.category === 'outerwear') {
      put(lathe(SG_BODY.coat, {
        from: g.length === 'short' ? 0.86 : 0.6
      }), up, m => {
        m.scale.z = 0.66;
      });
      [armL, armR].forEach(a => put(lathe(SG_BODY.arm, {
        from: -0.57,
        grow: 0.026
      }), a));
    } else {
      put(lathe(SG_BODY.torso, {
        from: 0.93,
        to: 1.47,
        grow: 0.016
      }), up, m => {
        m.scale.z = 0.6;
      });
      if (g.sleeve !== 'none') [armL, armR].forEach(a => put(lathe(SG_BODY.arm, {
        from: g.sleeve === 'short' ? -0.2 : -0.56,
        grow: 0.013
      }), a));
    }
    return {
      id: g.id,
      color: g.color,
      mat,
      meshes
    };
  }
  const S = {
    rot: 0,
    rotTarget: 0,
    zoom: 1,
    insetTop: 64,
    insetBottom: 196,
    pose: null,
    cur: Object.assign({}, SG_REST),
    fades: [],
    worn: {},
    dirty: true,
    raf: 0,
    zoomTimer: 0
  };
  function setGarments(list) {
    const next = {};
    (list || []).forEach(g => {
      next[g.category || 'tops'] = g;
    });
    Object.keys(S.worn).forEach(cat => {
      const w = S.worn[cat];
      if (next[cat] && next[cat].id === w.id && next[cat].color === w.color) return;
      S.fades = S.fades.filter(f => f.mat !== w.mat);
      w.mat.transparent = true;
      w.mat.needsUpdate = true;
      S.fades.push({
        mat: w.mat,
        out: true,
        t0: performance.now(),
        done: () => {
          w.meshes.forEach(m => {
            m.parent.remove(m);
            m.geometry.dispose();
          });
          w.mat.dispose();
        }
      });
      delete S.worn[cat];
    });
    Object.keys(next).forEach(cat => {
      if (S.worn[cat]) return;
      S.worn[cat] = wear(next[cat]);
      S.fades.push({
        mat: S.worn[cat].mat,
        out: false,
        t0: performance.now()
      });
    });
    S.dirty = true;
  }

  // Frame the figure between the top bar and whatever overlays the lower edge (insets in CSS px).
  function resize() {
    const w = el.clientWidth,
      h = el.clientHeight;
    if (!w || !h) return;
    renderer.setPixelRatio(Math.min((window.devicePixelRatio || 1) * S.zoom, 3));
    renderer.setSize(w, h, false);
    const avail = Math.max(120, h - S.insetTop - S.insetBottom);
    const bodyPx = Math.min(avail * 0.94, w * 2.6);
    const mPerPx = SG_HEIGHT / bodyPx,
      H = h * mPerPx;
    const dist = H / (2 * Math.tan(camera.fov * Math.PI / 360));
    const cy = H / 2 - (S.insetBottom + avail * 0.03) * mPerPx;
    camera.position.set(0, cy, dist);
    camera.lookAt(0, cy, 0);
    camera.near = Math.max(0.5, dist - 3);
    camera.far = dist + 6;
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    S.dirty = true;
  }
  const ro = new ResizeObserver(resize);
  ro.observe(el);
  resize();
  function tick(now) {
    let dirty = S.dirty;
    S.dirty = false;
    const dr = S.rotTarget - S.rot;
    if (Math.abs(dr) > 0.0004) {
      S.rot += dr * 0.22;
      dirty = true;
    }
    root.rotation.y = S.rot;
    const target = S.pose || SG_REST;
    for (const k in SG_REST) {
      const dv = (target[k] || 0) - S.cur[k];
      if (Math.abs(dv) > 0.0004) {
        S.cur[k] += dv * 0.16;
        dirty = true;
      }
    }
    upper.rotation.z = S.cur.lean;
    upper.rotation.y = S.cur.twist;
    headPivot.rotation.z = S.cur.head;
    armL.rotation.z = 0.1 + S.cur.armL;
    armR.rotation.z = -0.1 - S.cur.armR;
    if (S.fades.length) {
      dirty = true;
      S.fades = S.fades.filter(f => {
        const k = Math.max(0, Math.min(1, (now - f.t0) / 520));
        f.mat.opacity = f.out ? 1 - k : k;
        if (k < 1) return true;
        if (f.out) f.done();else {
          f.mat.transparent = false;
          f.mat.needsUpdate = true;
        }
        return false;
      });
    }
    if (dirty) renderer.render(scene, camera);
    S.raf = requestAnimationFrame(tick);
  }
  S.raf = requestAnimationFrame(tick);
  return {
    setRotation(deg) {
      S.rotTarget = deg * Math.PI / 180;
    },
    setZoom(z) {
      S.zoom = z;
      clearTimeout(S.zoomTimer);
      S.zoomTimer = setTimeout(resize, 180);
    },
    setInsets(top, bottom) {
      S.insetTop = top;
      S.insetBottom = bottom;
      resize();
    },
    setPose(p) {
      S.pose = p;
    },
    setGarments,
    dispose() {
      cancelAnimationFrame(S.raf);
      clearTimeout(S.zoomTimer);
      ro.disconnect();
      renderer.dispose();
      if (canvas.parentNode) canvas.parentNode.removeChild(canvas);
    }
  };
}
function MannequinAvatar({
  rotation = 0,
  zoom = 1,
  equippedGarments = [],
  livePose = null,
  insetTop = 64,
  insetBottom = 196,
  insetRight = 0
}) {
  const host = React.useRef(null);
  const rig = React.useRef(null);
  const [failed, setFailed] = React.useState(false);
  React.useEffect(() => {
    if (!window.THREE) {
      setFailed(true);
      return undefined;
    }
    let r;
    try {
      r = sgCreateRig(window.THREE, host.current);
    } catch (e) {
      console.warn('Mannequin: WebGL unavailable', e);
      setFailed(true);
      return undefined;
    }
    rig.current = r;
    return () => {
      r.dispose();
      rig.current = null;
    };
  }, []);
  React.useEffect(() => {
    if (rig.current) rig.current.setInsets(insetTop, insetBottom);
  }, [insetTop, insetBottom]);
  React.useEffect(() => {
    if (rig.current) rig.current.setRotation(rotation);
  }, [rotation]);
  React.useEffect(() => {
    if (rig.current) rig.current.setZoom(zoom);
  }, [zoom]);
  React.useEffect(() => {
    if (rig.current) rig.current.setGarments(equippedGarments);
  }, [equippedGarments]);
  React.useEffect(() => {
    if (rig.current) rig.current.setPose(livePose);
  }, [livePose]);
  return /*#__PURE__*/React.createElement("div", {
    ref: host,
    style: {
      position: 'absolute',
      top: 0,
      left: 0,
      bottom: 0,
      right: insetRight
    }
  }, failed ? /*#__PURE__*/React.createElement("div", {
    className: "kit-avatar-fallback"
  }, "3D preview unavailable in this browser") : null);
}
Object.assign(window, {
  MannequinAvatar
});
})(); } catch (e) { __ds_ns.__errors.push({ path: "ui_kits/mirror/Mannequin.jsx", error: String((e && e.message) || e) }); }

// ui_kits/mirror/Onboarding.jsx
try { (() => {
// Registration and setup. Neutral on purpose: black, white and the logo. Colour first appears on the backdrop step.
// Three steps: sign in (Auth0, one hosted flow for sign-in and sign-up), avatar, backdrop.
// Stacked in portrait, split (statement left, step right) in landscape.
const SG_ONB_STEPS = [{
  title: 'Get in.',
  desc: 'Sign in or sign up. It is the same flow.'
}, {
  title: 'Build your avatar.',
  desc: 'Three shots of your face, one of your body. You can redo it later.'
}, {
  title: 'Pick your backdrop.',
  desc: 'Change it any time, right on the mirror.'
}];
function Onboarding({
  onDone,
  onDemo
}) {
  const {
    Logo,
    Button,
    TextButton,
    BackdropPicker
  } = window.SupergeilDesignSystem_a3156e;
  const [step, setStep] = React.useState(0);
  const [busy, setBusy] = React.useState(false);
  const [account, setAccount] = React.useState(null);
  const [face, setFace] = React.useState({});
  const [body, setBody] = React.useState(null);
  const [mood, setMood] = React.useState('street');
  const signIn = async () => {
    setBusy(true);
    const res = await window.SupergeilAPI.auth();
    setBusy(false);
    setAccount(res);
    setStep(1);
  };
  const finish = () => onDone({
    account,
    mood,
    hasPhotos: sgHasPhotos(face, body),
    avatar: sgAvatarPayload(face, body)
  });
  const s = SG_ONB_STEPS[step];
  return /*#__PURE__*/React.createElement("div", {
    className: "kit-onb sg-neutral"
  }, /*#__PURE__*/React.createElement("header", {
    className: "kit-onb__bar"
  }, /*#__PURE__*/React.createElement(Logo, {
    height: 34
  }), /*#__PURE__*/React.createElement("div", {
    className: "kit-onb__nav"
  }, step > 0 ? /*#__PURE__*/React.createElement(TextButton, {
    tone: "quiet",
    onClick: () => setStep(step - 1)
  }, "Back") : null, /*#__PURE__*/React.createElement("span", null, step + 1, " / ", SG_ONB_STEPS.length))), /*#__PURE__*/React.createElement("div", {
    className: "kit-onb__body"
  }, /*#__PURE__*/React.createElement("div", {
    className: "kit-onb__intro"
  }, /*#__PURE__*/React.createElement("h1", {
    className: "kit-onb__title"
  }, s.title), /*#__PURE__*/React.createElement("p", {
    className: "kit-onb__desc"
  }, s.desc)), /*#__PURE__*/React.createElement("div", {
    className: "kit-onb__step",
    key: step
  }, step === 1 ? /*#__PURE__*/React.createElement(AvatarCapture, {
    face: face,
    setFace: setFace,
    body: body,
    setBody: setBody
  }) : step === 2 ? /*#__PURE__*/React.createElement(BackdropPicker, {
    size: "lg",
    value: mood,
    onChange: setMood
  }) : /*#__PURE__*/React.createElement("span", null), /*#__PURE__*/React.createElement("div", {
    className: "kit-onb__actions"
  }, step === 0 ? /*#__PURE__*/React.createElement(React.Fragment, null, /*#__PURE__*/React.createElement(Button, {
    size: "lg",
    block: true,
    loading: busy,
    onClick: signIn
  }, "Sign in"), /*#__PURE__*/React.createElement(TextButton, {
    tone: "quiet",
    onClick: onDemo
  }, "Enter demo studio")) : step === 1 ? /*#__PURE__*/React.createElement(React.Fragment, null, /*#__PURE__*/React.createElement(Button, {
    size: "lg",
    block: true,
    disabled: !sgHasPhotos(face, body),
    onClick: () => setStep(2)
  }, "Continue"), /*#__PURE__*/React.createElement(TextButton, {
    tone: "quiet",
    onClick: () => setStep(2)
  }, "Skip for now")) : /*#__PURE__*/React.createElement(Button, {
    size: "lg",
    block: true,
    onClick: finish
  }, "Open studio")))));
}
Object.assign(window, {
  Onboarding
});
})(); } catch (e) { __ds_ns.__errors.push({ path: "ui_kits/mirror/Onboarding.jsx", error: String((e && e.message) || e) }); }

// ui_kits/mirror/TopBar.jsx
try { (() => {
// Minimal floating top bar: wordmark left; Edit avatar plus either Sign in (demo studio) or the account icon (signed in).
function TopBar({
  signedIn,
  onEditAvatar,
  onAccount,
  onRegister
}) {
  const {
    Wordmark,
    TextButton,
    IconButton,
    Button
  } = window.SupergeilDesignSystem_a3156e;
  return /*#__PURE__*/React.createElement("header", {
    className: "kit-top"
  }, /*#__PURE__*/React.createElement(Wordmark, null), /*#__PURE__*/React.createElement("div", {
    className: "kit-top__actions"
  }, /*#__PURE__*/React.createElement(TextButton, {
    onClick: onEditAvatar
  }, "Edit avatar"), signedIn ? /*#__PURE__*/React.createElement(IconButton, {
    icon: "user-round",
    label: "Account",
    size: "sm",
    variant: "solid",
    onClick: onAccount
  }) : /*#__PURE__*/React.createElement(Button, {
    variant: "solid",
    size: "sm",
    onClick: onRegister
  }, "Sign in")));
}
Object.assign(window, {
  TopBar
});
})(); } catch (e) { __ds_ns.__errors.push({ path: "ui_kits/mirror/TopBar.jsx", error: String((e && e.message) || e) }); }

// ui_kits/mirror/WardrobeDock.jsx
try { (() => {
// Wardrobe dock. Along the lower edge it carries the Add clothes anchor, the rail, quiet filters above and the
// Live movement trigger beneath. On short landscape screens (layout "side") it turns into a narrow column on the right.
function WardrobeDock({
  layout,
  garments,
  equipped,
  filter,
  onFilter,
  onToggle,
  onRemove,
  onAddFiles,
  live,
  onToggleLive
}) {
  const {
    Dock,
    GarmentRail,
    GarmentTile,
    FilterTabs,
    Button,
    IconButton,
    Icon
  } = window.SupergeilDesignSystem_a3156e;
  const input = React.useRef(null);
  const side = layout === 'side';
  const orientation = side ? 'vertical' : 'horizontal';
  const shown = filter === 'all' || side ? garments : garments.filter(g => g.category === filter);
  return /*#__PURE__*/React.createElement("div", {
    className: "kit-wardrobe"
  }, /*#__PURE__*/React.createElement(Dock, {
    orientation: orientation,
    header: !side && garments.length > 1 ? /*#__PURE__*/React.createElement(FilterTabs, {
      options: window.SG_FILTERS,
      value: filter,
      onChange: onFilter
    }) : null,
    footer: side ? /*#__PURE__*/React.createElement(IconButton, {
      icon: "video",
      label: "Live movement",
      size: "sm",
      variant: live ? 'solid' : 'ghost',
      "aria-pressed": live,
      onClick: onToggleLive
    }) : null
  }, /*#__PURE__*/React.createElement("button", {
    type: "button",
    className: "kit-add",
    "aria-label": "Add clothes",
    onClick: () => input.current.click()
  }, /*#__PURE__*/React.createElement("span", {
    className: "kit-add__ring"
  }, /*#__PURE__*/React.createElement(Icon, {
    name: "plus",
    size: 18
  })), side ? null : /*#__PURE__*/React.createElement("span", null, "Add clothes")), /*#__PURE__*/React.createElement("input", {
    ref: input,
    type: "file",
    accept: "image/*",
    multiple: true,
    hidden: true,
    onChange: e => {
      onAddFiles(Array.from(e.target.files));
      e.target.value = '';
    }
  }), /*#__PURE__*/React.createElement("span", {
    className: "sg-dock__divider"
  }), /*#__PURE__*/React.createElement(GarmentRail, {
    orientation: orientation,
    emptyLabel: garments.length ? 'Nothing in this one yet' : 'Nothing here yet. Add some clothes.'
  }, shown.map(g => /*#__PURE__*/React.createElement(GarmentTile, {
    key: g.id,
    name: g.name,
    src: g.src,
    swatch: g.color,
    state: g.status,
    equipped: equipped[g.category] === g.id,
    onToggle: () => onToggle(g),
    onRemove: () => onRemove(g)
  })))), side ? null : /*#__PURE__*/React.createElement(Button, {
    variant: "quiet",
    size: "sm",
    icon: "video",
    "aria-pressed": live,
    onClick: onToggleLive
  }, "Live movement"));
}
Object.assign(window, {
  WardrobeDock
});
})(); } catch (e) { __ds_ns.__errors.push({ path: "ui_kits/mirror/WardrobeDock.jsx", error: String((e && e.message) || e) }); }

// ui_kits/mirror/api.js
try { (() => {
// Service layer for the fitting mirror. Mirrors src/services/api.ts in the product codebase:
// one module, one USE_MOCK_API switch, five endpoints plus the two sockets.
(function () {
  const USE_MOCK_API = true;
  const API_BASE = 'http://localhost:8000';
  const WS_GARMENTS = 'ws://localhost:8000/ws/garments';
  const WS_POSE = 'ws://localhost:8000/ws/pose';
  const wait = ms => new Promise(r => setTimeout(r, ms));
  const form = entries => {
    const f = new FormData();
    entries.forEach(([k, v]) => {
      if (v) f.append(k, v);
    });
    return f;
  };
  const post = (path, body, json) => fetch(API_BASE + path, {
    method: 'POST',
    credentials: 'include',
    body: json ? JSON.stringify(body) : body,
    headers: json ? {
      'Content-Type': 'application/json'
    } : undefined
  }).then(r => {
    if (!r.ok) throw new Error(path + ' ' + r.status);
    return r.json();
  });
  function guessCategory(name) {
    const n = (name || '').toLowerCase();
    if (/(pant|trouser|jean|denim|skirt|short|legging|chino)/.test(n)) return 'bottoms';
    if (/(coat|jacket|blazer|parka|trench|cardigan|gilet)/.test(n)) return 'outerwear';
    return 'tops';
  }

  // Mock-only: average the photo's colour (ignoring a white backdrop) so the placeholder mannequin can wear it.
  function sampleColor(url) {
    return new Promise(resolve => {
      const img = new Image();
      img.onerror = () => resolve('#9C958B');
      img.onload = () => {
        try {
          const c = document.createElement('canvas');
          c.width = c.height = 24;
          const x = c.getContext('2d');
          x.drawImage(img, 0, 0, 24, 24);
          const d = x.getImageData(0, 0, 24, 24).data;
          let r = 0,
            g = 0,
            b = 0,
            n = 0,
            R = 0,
            G = 0,
            B = 0,
            N = 0;
          for (let i = 0; i < d.length; i += 4) {
            if (d[i + 3] < 128) continue;
            R += d[i];
            G += d[i + 1];
            B += d[i + 2];
            N++;
            if (d[i] > 232 && d[i + 1] > 232 && d[i + 2] > 232) continue;
            r += d[i];
            g += d[i + 1];
            b += d[i + 2];
            n++;
          }
          if (!n) {
            r = R;
            g = G;
            b = B;
            n = N || 1;
          }
          resolve('rgb(' + Math.round(r / n) + ',' + Math.round(g / n) + ',' + Math.round(b / n) + ')');
        } catch (e) {
          resolve('#9C958B');
        }
      };
      img.src = url;
    });
  }

  // Auth0 Universal Login: sign-in and sign-up are one hosted flow, so there is no credentials form in the product.
  // Real mode should call auth0.loginWithRedirect() and resolve with the session once the callback lands.
  async function auth() {
    if (USE_MOCK_API) {
      await wait(900);
      return {
        token: 'demo',
        email: 'you@studio.local'
      };
    }
    return post('/auth/session', {}, true);
  }

  // face: { front, left, right } as File objects
  async function uploadFaceAngles(face) {
    if (USE_MOCK_API) {
      await wait(2600);
      return {
        ok: true
      };
    }
    return post('/avatar/face', form([['front', face.front], ['left', face.left], ['right', face.right]]));
  }
  async function uploadBodyPhoto(file) {
    if (USE_MOCK_API) {
      await wait(2400);
      return {
        avatarUrl: '/avatars/demo.glb'
      };
    }
    return post('/avatar/body', form([['photo', file]]));
  }

  // items: [{ id, file, name, previewUrl }]. onReady(id, garment) fires once per item as the queue drains.
  function batchUploadClothes(items, onReady) {
    if (USE_MOCK_API) {
      const timers = items.map((it, i) => setTimeout(async () => {
        onReady(it.id, {
          src: it.previewUrl,
          color: await sampleColor(it.previewUrl),
          category: guessCategory(it.name)
        });
      }, 4000 + i * 1100));
      return () => timers.forEach(clearTimeout);
    }
    const ws = new WebSocket(WS_GARMENTS);
    ws.onmessage = e => {
      const m = JSON.parse(e.data);
      if (m.type === 'garment_ready') onReady(m.clientId, {
        src: m.cutoutUrl,
        meshUrl: m.meshUrl,
        category: m.category,
        color: m.color
      });
    };
    post('/garments/batch', form(items.map(it => ['files', it.file]).concat([['clientIds', items.map(it => it.id).join(',')]])));
    return () => ws.close();
  }
  async function equipGarment(garmentId, on) {
    if (USE_MOCK_API) {
      await wait(850);
      return {
        ok: true
      };
    }
    return post('/avatar/equip', {
      garmentId,
      on
    }, true);
  }

  // Emits pose frames while Live movement is on. The mock is a slow idle sway, not real tracking.
  function subscribeLivePose(onPose) {
    if (USE_MOCK_API) {
      const t0 = performance.now();
      const id = setInterval(() => {
        const t = (performance.now() - t0) / 1000;
        onPose({
          lean: 0.05 * Math.sin(t * 0.9),
          twist: 0.14 * Math.sin(t * 0.5),
          armL: 0.32 + 0.3 * Math.sin(t * 1.1),
          armR: 0.24 + 0.24 * Math.sin(t * 0.8 + 1),
          head: 0.07 * Math.sin(t * 1.3)
        });
      }, 66);
      return () => clearInterval(id);
    }
    const ws = new WebSocket(WS_POSE);
    ws.onmessage = e => onPose(JSON.parse(e.data));
    return () => ws.close();
  }
  window.SupergeilAPI = {
    USE_MOCK_API,
    API_BASE,
    auth,
    uploadFaceAngles,
    uploadBodyPhoto,
    batchUploadClothes,
    equipGarment,
    subscribeLivePose,
    guessCategory
  };
})();
})(); } catch (e) { __ds_ns.__errors.push({ path: "ui_kits/mirror/api.js", error: String((e && e.message) || e) }); }

// ui_kits/mirror/data.js
try { (() => {
// Demo wardrobe. There are no real packshots yet, so each garment carries a fabric colour:
// the rail shows it as a hatched chip and the placeholder mannequin wears it. Add `src` when cutouts exist.
window.SG_DEMO_WARDROBE = [{
  id: 'g-coat',
  name: 'Camel wool coat',
  category: 'outerwear',
  color: '#B08D62',
  length: 'long'
}, {
  id: 'g-knit',
  name: 'Charcoal merino crew',
  category: 'tops',
  color: '#3B3936',
  sleeve: 'long'
}, {
  id: 'g-trouser',
  name: 'Ecru wide trouser',
  category: 'bottoms',
  color: '#D9CFBD',
  cut: 'trouser'
}, {
  id: 'g-tank',
  name: 'Ivory rib tank',
  category: 'tops',
  color: '#E8E0D2',
  sleeve: 'none'
}, {
  id: 'g-denim',
  name: 'Washed indigo denim',
  category: 'bottoms',
  color: '#4E5F78',
  cut: 'trouser'
}, {
  id: 'g-blazer',
  name: 'Black tailored blazer',
  category: 'outerwear',
  color: '#262422',
  length: 'short'
}, {
  id: 'g-shirt',
  name: 'Sky oxford shirt',
  category: 'tops',
  color: '#AEBFCF',
  sleeve: 'long'
}, {
  id: 'g-skirt',
  name: 'Graphite pleated skirt',
  category: 'bottoms',
  color: '#4A4744',
  cut: 'skirt'
}];
window.SG_FILTERS = [{
  value: 'all',
  label: 'All'
}, {
  value: 'tops',
  label: 'Tops'
}, {
  value: 'outerwear',
  label: 'Outerwear'
}, {
  value: 'bottoms',
  label: 'Bottoms'
}];
window.SG_FACE_SLOTS = [{
  key: 'front',
  label: 'Front'
}, {
  key: 'left',
  label: 'Left 3/4'
}, {
  key: 'right',
  label: 'Right 3/4'
}];
})(); } catch (e) { __ds_ns.__errors.push({ path: "ui_kits/mirror/data.js", error: String((e && e.message) || e) }); }

// ui_kits/mirror/tweaks-panel.jsx
try { (() => {
// @ds-adherence-ignore -- omelette starter scaffold (raw elements/hex/px by design)
// Copied omelette starter. Re-running copy_starter_component with this kind overwrites this file with the latest version (page content is unaffected).

/* BEGIN USAGE */
// tweaks-panel.jsx
// Reusable Tweaks shell + form-control helpers.
// Exports (to window): useTweaks, TweaksPanel, TweakSection, TweakRow, TweakSlider,
//   TweakToggle, TweakRadio, TweakSelect, TweakText, TweakNumber, TweakColor, TweakButton.
//
// Owns the host protocol (listens for __activate_edit_mode / __deactivate_edit_mode,
// posts __edit_mode_available / __edit_mode_set_keys / __edit_mode_dismissed) so
// individual prototypes don't re-roll it. Ships a consistent set of controls so you
// don't hand-draw <input type="range">, segmented radios, steppers, etc.
//
// Usage (in an HTML file that loads React + Babel):
//
//   const TWEAK_DEFAULTS = /*EDITMODE-BEGIN*/{
//     "primaryColor": "#D97757",
//     "palette": ["#D97757", "#29261b", "#f6f4ef"],
//     "fontSize": 16,
//     "density": "regular",
//     "dark": false
//   }/*EDITMODE-END*/;
//
//   function App() {
//     const [t, setTweak] = useTweaks(TWEAK_DEFAULTS);
//     return (
//       <div style={{ fontSize: t.fontSize, color: t.primaryColor }}>
//         Hello
//         <TweaksPanel>
//           <TweakSection label="Typography" />
//           <TweakSlider label="Font size" value={t.fontSize} min={10} max={32} unit="px"
//                        onChange={(v) => setTweak('fontSize', v)} />
//           <TweakRadio  label="Density" value={t.density}
//                        options={['compact', 'regular', 'comfy']}
//                        onChange={(v) => setTweak('density', v)} />
//           <TweakSection label="Theme" />
//           <TweakColor  label="Primary" value={t.primaryColor}
//                        options={['#D97757', '#2A6FDB', '#1F8A5B', '#7A5AE0']}
//                        onChange={(v) => setTweak('primaryColor', v)} />
//           <TweakColor  label="Palette" value={t.palette}
//                        options={[['#D97757', '#29261b', '#f6f4ef'],
//                                  ['#475569', '#0f172a', '#f1f5f9']]}
//                        onChange={(v) => setTweak('palette', v)} />
//           <TweakToggle label="Dark mode" value={t.dark}
//                        onChange={(v) => setTweak('dark', v)} />
//         </TweaksPanel>
//       </div>
//     );
//   }
//
// TweakRadio is the segmented control for 2–3 short options (auto-falls-back to
// TweakSelect past ~16/~10 chars per label); reach for TweakSelect directly when
// options are many or long. For color tweaks always curate 3-4 options rather than
// a free picker; an option can also be a whole 2–5 color palette (the stored value
// is the array). The Tweak* controls are a floor, not a ceiling — build custom
// controls inside the panel if a tweak calls for UI they don't cover.
/* END USAGE */
// ─────────────────────────────────────────────────────────────────────────────

const __TWEAKS_STYLE = `
  .twk-panel{position:fixed;right:16px;bottom:16px;z-index:2147483646;width:280px;
    max-height:calc(100vh - 32px);display:flex;flex-direction:column;
    transform:scale(var(--dc-inv-zoom,1));transform-origin:bottom right;
    background:rgba(250,249,247,.78);color:#29261b;
    -webkit-backdrop-filter:blur(24px) saturate(160%);backdrop-filter:blur(24px) saturate(160%);
    border:.5px solid rgba(255,255,255,.6);border-radius:14px;
    box-shadow:0 1px 0 rgba(255,255,255,.5) inset,0 12px 40px rgba(0,0,0,.18);
    font:11.5px/1.4 ui-sans-serif,system-ui,-apple-system,sans-serif;overflow:hidden}
  .twk-hd{display:flex;align-items:center;justify-content:space-between;
    padding:10px 8px 10px 14px;cursor:move;user-select:none}
  .twk-hd b{font-size:12px;font-weight:600;letter-spacing:.01em}
  .twk-x{appearance:none;border:0;background:transparent;color:rgba(41,38,27,.55);
    width:22px;height:22px;border-radius:6px;cursor:default;font-size:13px;line-height:1}
  .twk-x:hover{background:rgba(0,0,0,.06);color:#29261b}
  .twk-body{padding:2px 14px 14px;display:flex;flex-direction:column;gap:10px;
    overflow-y:auto;overflow-x:hidden;min-height:0;
    scrollbar-width:thin;scrollbar-color:rgba(0,0,0,.15) transparent}
  .twk-body::-webkit-scrollbar{width:8px}
  .twk-body::-webkit-scrollbar-track{background:transparent;margin:2px}
  .twk-body::-webkit-scrollbar-thumb{background:rgba(0,0,0,.15);border-radius:4px;
    border:2px solid transparent;background-clip:content-box}
  .twk-body::-webkit-scrollbar-thumb:hover{background:rgba(0,0,0,.25);
    border:2px solid transparent;background-clip:content-box}
  .twk-row{display:flex;flex-direction:column;gap:5px}
  .twk-row-h{flex-direction:row;align-items:center;justify-content:space-between;gap:10px}
  .twk-lbl{display:flex;justify-content:space-between;align-items:baseline;
    color:rgba(41,38,27,.72)}
  .twk-lbl>span:first-child{font-weight:500}
  .twk-val{color:rgba(41,38,27,.5);font-variant-numeric:tabular-nums}

  .twk-sect{font-size:10px;font-weight:600;letter-spacing:.06em;text-transform:uppercase;
    color:rgba(41,38,27,.45);padding:10px 0 0}
  .twk-sect:first-child{padding-top:0}

  .twk-field{appearance:none;box-sizing:border-box;width:100%;min-width:0;height:26px;padding:0 8px;
    border:.5px solid rgba(0,0,0,.1);border-radius:7px;
    background:rgba(255,255,255,.6);color:inherit;font:inherit;outline:none}
  .twk-field:focus{border-color:rgba(0,0,0,.25);background:rgba(255,255,255,.85)}
  select.twk-field{padding-right:22px;
    background-image:url("data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' width='10' height='6' viewBox='0 0 10 6'><path fill='rgba(0,0,0,.5)' d='M0 0h10L5 6z'/></svg>");
    background-repeat:no-repeat;background-position:right 8px center}

  .twk-slider{appearance:none;-webkit-appearance:none;width:100%;height:4px;margin:6px 0;
    border-radius:999px;background:rgba(0,0,0,.12);outline:none}
  .twk-slider::-webkit-slider-thumb{-webkit-appearance:none;appearance:none;
    width:14px;height:14px;border-radius:50%;background:#fff;
    border:.5px solid rgba(0,0,0,.12);box-shadow:0 1px 3px rgba(0,0,0,.2);cursor:default}
  .twk-slider::-moz-range-thumb{width:14px;height:14px;border-radius:50%;
    background:#fff;border:.5px solid rgba(0,0,0,.12);box-shadow:0 1px 3px rgba(0,0,0,.2);cursor:default}

  .twk-seg{position:relative;display:flex;padding:2px;border-radius:8px;
    background:rgba(0,0,0,.06);user-select:none}
  .twk-seg-thumb{position:absolute;top:2px;bottom:2px;border-radius:6px;
    background:rgba(255,255,255,.9);box-shadow:0 1px 2px rgba(0,0,0,.12);
    transition:left .15s cubic-bezier(.3,.7,.4,1),width .15s}
  .twk-seg.dragging .twk-seg-thumb{transition:none}
  .twk-seg button{appearance:none;position:relative;z-index:1;flex:1;border:0;
    background:transparent;color:inherit;font:inherit;font-weight:500;min-height:22px;
    border-radius:6px;cursor:default;padding:4px 6px;line-height:1.2;
    overflow-wrap:anywhere}

  .twk-toggle{position:relative;width:32px;height:18px;border:0;border-radius:999px;
    background:rgba(0,0,0,.15);transition:background .15s;cursor:default;padding:0}
  .twk-toggle[data-on="1"]{background:#34c759}
  .twk-toggle i{position:absolute;top:2px;left:2px;width:14px;height:14px;border-radius:50%;
    background:#fff;box-shadow:0 1px 2px rgba(0,0,0,.25);transition:transform .15s}
  .twk-toggle[data-on="1"] i{transform:translateX(14px)}

  .twk-num{display:flex;align-items:center;box-sizing:border-box;min-width:0;height:26px;padding:0 0 0 8px;
    border:.5px solid rgba(0,0,0,.1);border-radius:7px;background:rgba(255,255,255,.6)}
  .twk-num-lbl{font-weight:500;color:rgba(41,38,27,.6);cursor:ew-resize;
    user-select:none;padding-right:8px}
  .twk-num input{flex:1;min-width:0;height:100%;border:0;background:transparent;
    font:inherit;font-variant-numeric:tabular-nums;text-align:right;padding:0 8px 0 0;
    outline:none;color:inherit;-moz-appearance:textfield}
  .twk-num input::-webkit-inner-spin-button,.twk-num input::-webkit-outer-spin-button{
    -webkit-appearance:none;margin:0}
  .twk-num-unit{padding-right:8px;color:rgba(41,38,27,.45)}

  .twk-btn{appearance:none;height:26px;padding:0 12px;border:0;border-radius:7px;
    background:rgba(0,0,0,.78);color:#fff;font:inherit;font-weight:500;cursor:default}
  .twk-btn:hover{background:rgba(0,0,0,.88)}
  .twk-btn.secondary{background:rgba(0,0,0,.06);color:inherit}
  .twk-btn.secondary:hover{background:rgba(0,0,0,.1)}

  .twk-swatch{appearance:none;-webkit-appearance:none;width:56px;height:22px;
    border:.5px solid rgba(0,0,0,.1);border-radius:6px;padding:0;cursor:default;
    background:transparent;flex-shrink:0}
  .twk-swatch::-webkit-color-swatch-wrapper{padding:0}
  .twk-swatch::-webkit-color-swatch{border:0;border-radius:5.5px}
  .twk-swatch::-moz-color-swatch{border:0;border-radius:5.5px}

  .twk-chips{display:flex;gap:6px}
  .twk-chip{position:relative;appearance:none;flex:1;min-width:0;height:46px;
    padding:0;border:0;border-radius:6px;overflow:hidden;cursor:default;
    box-shadow:0 0 0 .5px rgba(0,0,0,.12),0 1px 2px rgba(0,0,0,.06);
    transition:transform .12s cubic-bezier(.3,.7,.4,1),box-shadow .12s}
  .twk-chip:hover{transform:translateY(-1px);
    box-shadow:0 0 0 .5px rgba(0,0,0,.18),0 4px 10px rgba(0,0,0,.12)}
  .twk-chip[data-on="1"]{box-shadow:0 0 0 1.5px rgba(0,0,0,.85),
    0 2px 6px rgba(0,0,0,.15)}
  .twk-chip>span{position:absolute;top:0;bottom:0;right:0;width:34%;
    display:flex;flex-direction:column;box-shadow:-1px 0 0 rgba(0,0,0,.1)}
  .twk-chip>span>i{flex:1;box-shadow:0 -1px 0 rgba(0,0,0,.1)}
  .twk-chip>span>i:first-child{box-shadow:none}
  .twk-chip svg{position:absolute;top:6px;left:6px;width:13px;height:13px;
    filter:drop-shadow(0 1px 1px rgba(0,0,0,.3))}
`;

// ── useTweaks ───────────────────────────────────────────────────────────────
// Single source of truth for tweak values. setTweak persists via the host
// (__edit_mode_set_keys → host rewrites the EDITMODE block on disk).
function useTweaks(defaults) {
  const [values, setValues] = React.useState(defaults);
  // Accepts either setTweak('key', value) or setTweak({ key: value, ... }) so a
  // useState-style call doesn't write a "[object Object]" key into the persisted
  // JSON block.
  const setTweak = React.useCallback((keyOrEdits, val) => {
    const edits = typeof keyOrEdits === 'object' && keyOrEdits !== null ? keyOrEdits : {
      [keyOrEdits]: val
    };
    setValues(prev => ({
      ...prev,
      ...edits
    }));
    window.parent.postMessage({
      type: '__edit_mode_set_keys',
      edits
    }, '*');
    // Same-window signal so in-page listeners (deck-stage rail thumbnails)
    // can react — the parent message only reaches the host, not peers.
    window.dispatchEvent(new CustomEvent('tweakchange', {
      detail: edits
    }));
  }, []);
  return [values, setTweak];
}

// ── TweaksPanel ─────────────────────────────────────────────────────────────
// Floating shell. Registers the protocol listener BEFORE announcing
// availability — if the announce ran first, the host's activate could land
// before our handler exists and the toolbar toggle would silently no-op.
// The close button posts __edit_mode_dismissed so the host's toolbar toggle
// flips off in lockstep; the host echoes __deactivate_edit_mode back which
// is what actually hides the panel.
function TweaksPanel({
  title = 'Tweaks',
  children
}) {
  const [open, setOpen] = React.useState(false);
  const dragRef = React.useRef(null);
  const offsetRef = React.useRef({
    x: 16,
    y: 16
  });
  const PAD = 16;
  const clampToViewport = React.useCallback(() => {
    const panel = dragRef.current;
    if (!panel) return;
    const w = panel.offsetWidth,
      h = panel.offsetHeight;
    const maxRight = Math.max(PAD, window.innerWidth - w - PAD);
    const maxBottom = Math.max(PAD, window.innerHeight - h - PAD);
    offsetRef.current = {
      x: Math.min(maxRight, Math.max(PAD, offsetRef.current.x)),
      y: Math.min(maxBottom, Math.max(PAD, offsetRef.current.y))
    };
    panel.style.right = offsetRef.current.x + 'px';
    panel.style.bottom = offsetRef.current.y + 'px';
  }, []);
  React.useEffect(() => {
    if (!open) return;
    clampToViewport();
    if (typeof ResizeObserver === 'undefined') {
      window.addEventListener('resize', clampToViewport);
      return () => window.removeEventListener('resize', clampToViewport);
    }
    const ro = new ResizeObserver(clampToViewport);
    ro.observe(document.documentElement);
    return () => ro.disconnect();
  }, [open, clampToViewport]);
  React.useEffect(() => {
    const onMsg = e => {
      const t = e?.data?.type;
      if (t === '__activate_edit_mode') setOpen(true);else if (t === '__deactivate_edit_mode') setOpen(false);
    };
    window.addEventListener('message', onMsg);
    window.parent.postMessage({
      type: '__edit_mode_available'
    }, '*');
    return () => window.removeEventListener('message', onMsg);
  }, []);
  const dismiss = () => {
    setOpen(false);
    window.parent.postMessage({
      type: '__edit_mode_dismissed'
    }, '*');
  };
  const onDragStart = e => {
    const panel = dragRef.current;
    if (!panel) return;
    const r = panel.getBoundingClientRect();
    const sx = e.clientX,
      sy = e.clientY;
    const startRight = window.innerWidth - r.right;
    const startBottom = window.innerHeight - r.bottom;
    const move = ev => {
      offsetRef.current = {
        x: startRight - (ev.clientX - sx),
        y: startBottom - (ev.clientY - sy)
      };
      clampToViewport();
    };
    const up = () => {
      window.removeEventListener('mousemove', move);
      window.removeEventListener('mouseup', up);
    };
    window.addEventListener('mousemove', move);
    window.addEventListener('mouseup', up);
  };

  // data-om-starter: inert presence marker — Claude Design's starter-usage
  // probe reads it. The closed panel renders nothing, so the marker rides
  // the <html> element as an attribute instead of a rendered node — zero
  // elements added, so page CSS (even structural selectors like
  // :nth-child) can never observe it. It records that the page WIRES a
  // tweaks panel, whether or not the panel is open. Keep this effect.
  React.useEffect(() => {
    document.documentElement.setAttribute('data-om-starter', 'tweaks-panel');
    return () => document.documentElement.removeAttribute('data-om-starter');
  }, []);
  if (!open) return null;
  return /*#__PURE__*/React.createElement(React.Fragment, null, /*#__PURE__*/React.createElement("style", null, __TWEAKS_STYLE), /*#__PURE__*/React.createElement("div", {
    ref: dragRef,
    className: "twk-panel",
    "data-omelette-chrome": "",
    style: {
      right: offsetRef.current.x,
      bottom: offsetRef.current.y
    }
  }, /*#__PURE__*/React.createElement("div", {
    className: "twk-hd",
    onMouseDown: onDragStart
  }, /*#__PURE__*/React.createElement("b", null, title), /*#__PURE__*/React.createElement("button", {
    className: "twk-x",
    "aria-label": "Close tweaks",
    onMouseDown: e => e.stopPropagation(),
    onClick: dismiss
  }, "\u2715")), /*#__PURE__*/React.createElement("div", {
    className: "twk-body"
  }, children)));
}

// ── Layout helpers ──────────────────────────────────────────────────────────

function TweakSection({
  label,
  children
}) {
  return /*#__PURE__*/React.createElement(React.Fragment, null, /*#__PURE__*/React.createElement("div", {
    className: "twk-sect"
  }, label), children);
}
function TweakRow({
  label,
  value,
  children,
  inline = false
}) {
  return /*#__PURE__*/React.createElement("div", {
    className: inline ? 'twk-row twk-row-h' : 'twk-row'
  }, /*#__PURE__*/React.createElement("div", {
    className: "twk-lbl"
  }, /*#__PURE__*/React.createElement("span", null, label), value != null && /*#__PURE__*/React.createElement("span", {
    className: "twk-val"
  }, value)), children);
}

// ── Controls ────────────────────────────────────────────────────────────────

function TweakSlider({
  label,
  value,
  min = 0,
  max = 100,
  step = 1,
  unit = '',
  onChange
}) {
  return /*#__PURE__*/React.createElement(TweakRow, {
    label: label,
    value: `${value}${unit}`
  }, /*#__PURE__*/React.createElement("input", {
    type: "range",
    className: "twk-slider",
    min: min,
    max: max,
    step: step,
    value: value,
    onChange: e => onChange(Number(e.target.value))
  }));
}
function TweakToggle({
  label,
  value,
  onChange
}) {
  return /*#__PURE__*/React.createElement("div", {
    className: "twk-row twk-row-h"
  }, /*#__PURE__*/React.createElement("div", {
    className: "twk-lbl"
  }, /*#__PURE__*/React.createElement("span", null, label)), /*#__PURE__*/React.createElement("button", {
    type: "button",
    className: "twk-toggle",
    "data-on": value ? '1' : '0',
    role: "switch",
    "aria-checked": !!value,
    onClick: () => onChange(!value)
  }, /*#__PURE__*/React.createElement("i", null)));
}
function TweakRadio({
  label,
  value,
  options,
  onChange
}) {
  const trackRef = React.useRef(null);
  const [dragging, setDragging] = React.useState(false);
  // The active value is read by pointer-move handlers attached for the lifetime
  // of a drag — ref it so a stale closure doesn't fire onChange for every move.
  const valueRef = React.useRef(value);
  valueRef.current = value;

  // Segments wrap mid-word once per-segment width runs out. The track is
  // ~248px (280 panel − 28 body pad − 4 seg pad), each button loses 12px
  // to its own padding, and 11.5px system-ui averages ~6.3px/char — so 2
  // options fit ~16 chars each, 3 fit ~10. Past that (or >3 options), fall
  // back to a dropdown rather than wrap.
  const labelLen = o => String(typeof o === 'object' ? o.label : o).length;
  const maxLen = options.reduce((m, o) => Math.max(m, labelLen(o)), 0);
  const fitsAsSegments = maxLen <= ({
    2: 16,
    3: 10
  }[options.length] ?? 0);
  if (!fitsAsSegments) {
    // <select> emits strings — map back to the original option value so the
    // fallback stays type-preserving (numbers, booleans) like the segment path.
    const resolve = s => {
      const m = options.find(o => String(typeof o === 'object' ? o.value : o) === s);
      return m === undefined ? s : typeof m === 'object' ? m.value : m;
    };
    return /*#__PURE__*/React.createElement(TweakSelect, {
      label: label,
      value: value,
      options: options,
      onChange: s => onChange(resolve(s))
    });
  }
  const opts = options.map(o => typeof o === 'object' ? o : {
    value: o,
    label: o
  });
  const idx = Math.max(0, opts.findIndex(o => o.value === value));
  const n = opts.length;
  const segAt = clientX => {
    const r = trackRef.current.getBoundingClientRect();
    const inner = r.width - 4;
    const i = Math.floor((clientX - r.left - 2) / inner * n);
    return opts[Math.max(0, Math.min(n - 1, i))].value;
  };
  const onPointerDown = e => {
    setDragging(true);
    const v0 = segAt(e.clientX);
    if (v0 !== valueRef.current) onChange(v0);
    const move = ev => {
      if (!trackRef.current) return;
      const v = segAt(ev.clientX);
      if (v !== valueRef.current) onChange(v);
    };
    const up = () => {
      setDragging(false);
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
    };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
  };
  return /*#__PURE__*/React.createElement(TweakRow, {
    label: label
  }, /*#__PURE__*/React.createElement("div", {
    ref: trackRef,
    role: "radiogroup",
    onPointerDown: onPointerDown,
    className: dragging ? 'twk-seg dragging' : 'twk-seg'
  }, /*#__PURE__*/React.createElement("div", {
    className: "twk-seg-thumb",
    style: {
      left: `calc(2px + ${idx} * (100% - 4px) / ${n})`,
      width: `calc((100% - 4px) / ${n})`
    }
  }), opts.map(o => /*#__PURE__*/React.createElement("button", {
    key: o.value,
    type: "button",
    role: "radio",
    "aria-checked": o.value === value
  }, o.label))));
}
function TweakSelect({
  label,
  value,
  options,
  onChange
}) {
  return /*#__PURE__*/React.createElement(TweakRow, {
    label: label
  }, /*#__PURE__*/React.createElement("select", {
    className: "twk-field",
    value: value,
    onChange: e => onChange(e.target.value)
  }, options.map(o => {
    const v = typeof o === 'object' ? o.value : o;
    const l = typeof o === 'object' ? o.label : o;
    return /*#__PURE__*/React.createElement("option", {
      key: v,
      value: v
    }, l);
  })));
}
function TweakText({
  label,
  value,
  placeholder,
  onChange
}) {
  return /*#__PURE__*/React.createElement(TweakRow, {
    label: label
  }, /*#__PURE__*/React.createElement("input", {
    className: "twk-field",
    type: "text",
    value: value,
    placeholder: placeholder,
    onChange: e => onChange(e.target.value)
  }));
}
function TweakNumber({
  label,
  value,
  min,
  max,
  step = 1,
  unit = '',
  onChange
}) {
  const clamp = n => {
    if (min != null && n < min) return min;
    if (max != null && n > max) return max;
    return n;
  };
  const startRef = React.useRef({
    x: 0,
    val: 0
  });
  const onScrubStart = e => {
    e.preventDefault();
    startRef.current = {
      x: e.clientX,
      val: value
    };
    const decimals = (String(step).split('.')[1] || '').length;
    const move = ev => {
      const dx = ev.clientX - startRef.current.x;
      const raw = startRef.current.val + dx * step;
      const snapped = Math.round(raw / step) * step;
      onChange(clamp(Number(snapped.toFixed(decimals))));
    };
    const up = () => {
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
    };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
  };
  return /*#__PURE__*/React.createElement("div", {
    className: "twk-num"
  }, /*#__PURE__*/React.createElement("span", {
    className: "twk-num-lbl",
    onPointerDown: onScrubStart
  }, label), /*#__PURE__*/React.createElement("input", {
    type: "number",
    value: value,
    min: min,
    max: max,
    step: step,
    onChange: e => onChange(clamp(Number(e.target.value)))
  }), unit && /*#__PURE__*/React.createElement("span", {
    className: "twk-num-unit"
  }, unit));
}

// Relative-luminance contrast pick — checkmarks drawn over a swatch need to
// read on both #111 and #fafafa without per-option configuration. Hex input
// only (#rgb / #rrggbb); named or rgb()/hsl() colors fall through to "light".
function __twkIsLight(hex) {
  const h = String(hex).replace('#', '');
  const x = h.length === 3 ? h.replace(/./g, c => c + c) : h.padEnd(6, '0');
  const n = parseInt(x.slice(0, 6), 16);
  if (Number.isNaN(n)) return true;
  const r = n >> 16 & 255,
    g = n >> 8 & 255,
    b = n & 255;
  return r * 299 + g * 587 + b * 114 > 148000;
}
const __TwkCheck = ({
  light
}) => /*#__PURE__*/React.createElement("svg", {
  viewBox: "0 0 14 14",
  "aria-hidden": "true"
}, /*#__PURE__*/React.createElement("path", {
  d: "M3 7.2 5.8 10 11 4.2",
  fill: "none",
  strokeWidth: "2.2",
  strokeLinecap: "round",
  strokeLinejoin: "round",
  stroke: light ? 'rgba(0,0,0,.78)' : '#fff'
}));

// TweakColor — curated color/palette picker. Each option is either a single
// hex string or an array of 1-5 hex strings; the card adapts — a lone color
// renders solid, a palette renders colors[0] as the hero (left ~2/3) with the
// rest stacked in a sharp column on the right. onChange emits the
// option in the shape it was passed (string stays string, array stays array).
// Without options it falls back to the native color input for back-compat.
function TweakColor({
  label,
  value,
  options,
  onChange
}) {
  if (!options || !options.length) {
    return /*#__PURE__*/React.createElement("div", {
      className: "twk-row twk-row-h"
    }, /*#__PURE__*/React.createElement("div", {
      className: "twk-lbl"
    }, /*#__PURE__*/React.createElement("span", null, label)), /*#__PURE__*/React.createElement("input", {
      type: "color",
      className: "twk-swatch",
      value: value,
      onChange: e => onChange(e.target.value)
    }));
  }
  // Native <input type=color> emits lowercase hex per the HTML spec, so
  // compare case-insensitively. String() guards JSON.stringify(undefined),
  // which returns the primitive undefined (no .toLowerCase).
  const key = o => String(JSON.stringify(o)).toLowerCase();
  const cur = key(value);
  return /*#__PURE__*/React.createElement(TweakRow, {
    label: label
  }, /*#__PURE__*/React.createElement("div", {
    className: "twk-chips",
    role: "radiogroup"
  }, options.map((o, i) => {
    const colors = Array.isArray(o) ? o : [o];
    const [hero, ...rest] = colors;
    const sup = rest.slice(0, 4);
    const on = key(o) === cur;
    return /*#__PURE__*/React.createElement("button", {
      key: i,
      type: "button",
      className: "twk-chip",
      role: "radio",
      "aria-checked": on,
      "data-on": on ? '1' : '0',
      "aria-label": colors.join(', '),
      title: colors.join(' · '),
      style: {
        background: hero
      },
      onClick: () => onChange(o)
    }, sup.length > 0 && /*#__PURE__*/React.createElement("span", null, sup.map((c, j) => /*#__PURE__*/React.createElement("i", {
      key: j,
      style: {
        background: c
      }
    }))), on && /*#__PURE__*/React.createElement(__TwkCheck, {
      light: __twkIsLight(hero)
    }));
  })));
}
function TweakButton({
  label,
  onClick,
  secondary = false
}) {
  return /*#__PURE__*/React.createElement("button", {
    type: "button",
    className: secondary ? 'twk-btn secondary' : 'twk-btn',
    onClick: onClick
  }, label);
}
Object.assign(window, {
  useTweaks,
  TweaksPanel,
  TweakSection,
  TweakRow,
  TweakSlider,
  TweakToggle,
  TweakRadio,
  TweakSelect,
  TweakText,
  TweakNumber,
  TweakColor,
  TweakButton
});
})(); } catch (e) { __ds_ns.__errors.push({ path: "ui_kits/mirror/tweaks-panel.jsx", error: String((e && e.message) || e) }); }

__ds_ns.Button = __ds_scope.Button;

__ds_ns.Eyebrow = __ds_scope.Eyebrow;

__ds_ns.Icon = __ds_scope.Icon;

__ds_ns.ICON_NAMES = __ds_scope.ICON_NAMES;

__ds_ns.IconButton = __ds_scope.IconButton;

__ds_ns.Input = __ds_scope.Input;

__ds_ns.Logo = __ds_scope.Logo;

__ds_ns.Spinner = __ds_scope.Spinner;

__ds_ns.TextButton = __ds_scope.TextButton;

__ds_ns.Wordmark = __ds_scope.Wordmark;

__ds_ns.MirrorViewport = __ds_scope.MirrorViewport;

__ds_ns.PipPreview = __ds_scope.PipPreview;

__ds_ns.StatusCaption = __ds_scope.StatusCaption;

__ds_ns.BackdropPicker = __ds_scope.BackdropPicker;

__ds_ns.Sheet = __ds_scope.Sheet;

__ds_ns.UploadSlot = __ds_scope.UploadSlot;

__ds_ns.Dock = __ds_scope.Dock;

__ds_ns.FilterTabs = __ds_scope.FilterTabs;

__ds_ns.GarmentRail = __ds_scope.GarmentRail;

__ds_ns.GarmentTile = __ds_scope.GarmentTile;

})();
