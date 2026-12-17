const colors = require('tailwindcss/colors')

// Each role has its own palette: e.g. text-acqua-600 is a link,
// while bg-acqua-600 is a filled button with a white label.
const night = {}
function rgb(hex) {
  const digits = hex.length === 4 ? hex.slice(1).replace(/./g, '$&$&') : hex.slice(1)
  return digits.match(/../g).map(pair => parseInt(pair, 16)).join(' ')
}

function themed(role, day, dark) {
  const variable = `--${role}`
  night[variable] = rgb(dark)
  return `rgb(var(${variable}, ${rgb(day)}) / <alpha-value>)`
}

function shades(role, palette, overrides) {
  return Object.fromEntries(Object.entries(overrides).map(([key, value]) =>
    [key, themed(`${role}-${key}`, palette[key], value)]
  ))
}

const backgroundColor = {
  white: themed('surface', colors.white, '#19232f'),
  slate: shades('surface', colors.slate, {
    50: '#243242', 100: '#2b3b4d', 200: '#3a4e63',
    800: '#293b4d', 900: '#19232f', 950: '#101720',
  }),
}
const textColor = {
  slate: shades('ink', colors.slate, {
    400: '#a5b6c9', 500: '#b1c1d2', 600: '#c1cfde',
    700: '#d6e1ec', 800: '#e7eef6', 900: '#f4f8fc',
  }),
}
const borderColor = {
  slate: shades('line', colors.slate, {
    100: '#2d3d4f', 200: '#384b5e', 300: '#506980', 800: '#2d3d4f',
  }),
}

// Feed the variables to Tailwind so opacity, hover, group-hover and
// disabled variants all resolve from the same colors.
const accents = {
  sky:     ['#14334a', '#174766', '#285e80'],
  cyan:    ['#123740', '#164653', '#226371'],
  teal:    ['#163939', '#154745', '#23645e'],
  emerald: ['#153831', '#16483b', '#25624f'],
  amber:   ['#3c3020', '#503c20', '#76552a'],
  rose:    ['#402433', '#52293a', '#7a344b'],
  blue:    ['#1d3051', '#213e62', '#355785'],
  purple:  ['#312748', '#42315d', '#5f4484'],
  violet:  ['#302a4a', '#3e335e', '#594a85'],
}
for (const [name, [soft, strong, line]] of Object.entries(accents)) {
  const palette = colors[name]
  backgroundColor[name] = shades(`surface-${name}`, palette, { 50: soft, 100: strong, 200: line })
  borderColor[name] = shades(`line-${name}`, palette, { 100: line, 200: line, 300: palette[600] })
  textColor[name] = shades(`ink-${name}`, palette, {
    500: palette[400], 600: palette[300], 700: palette[300],
    800: palette[200], 900: palette[100], 950: palette[50],
  })
}
// Solid controls use white labels, unlike the tinted status badges.
backgroundColor.sky[600] = themed('surface-sky-600', colors.sky[600], '#0374af')
backgroundColor.emerald[600] = themed('surface-emerald-600', colors.emerald[600], '#07835f')
backgroundColor.amber[600] = themed('surface-amber-600', colors.amber[600], '#a95b09')

for (const palette of [backgroundColor, textColor, borderColor]) {
  palette.acqua = palette.sky
  palette.vital = palette.emerald
}

/** @type {import('tailwindcss').Config} */
module.exports = {
  darkMode: 'class',
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  theme: {
    extend: {
      backgroundColor,
      textColor,
      borderColor,
      divideColor: borderColor,
      ringColor: { slate: borderColor.slate },
      colors: {
        acqua: colors.sky,
        vital: colors.emerald,
      }
    },
  },
  plugins: [({ addBase }) => addBase({ 'html.dark': night })],
}
