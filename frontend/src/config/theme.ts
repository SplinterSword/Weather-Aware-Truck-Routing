import { createSystem, defaultConfig, defineConfig } from '@chakra-ui/react'

/** Spotter-inspired navy/teal identity, adapted to light and dark modes. */
const config = defineConfig({
  theme: {
    tokens: {
      colors: {
        navy: {
          950: { value: '#07131a' },
          900: { value: '#0d1116' },
          800: { value: '#1c2227' },
          700: { value: '#282b33' },
          600: { value: '#043344' },
        },
        teal: {
          300: { value: '#5fdede' },
          400: { value: '#40e0d0' },
          500: { value: '#2bb8ad' },
        },
      },
    },
    semanticTokens: {
      colors: {
        bg: {
          DEFAULT: { value: { _light: '#fafbfa', _dark: '{colors.navy.900}' } },
          subtle: { value: { _light: '#ffffff', _dark: '{colors.navy.800}' } },
          muted: { value: { _light: '#eef2f2', _dark: '{colors.navy.700}' } },
          panel: { value: { _light: '#ffffff', _dark: '{colors.navy.800}' } },
        },
        fg: {
          DEFAULT: { value: { _light: '#0d1116', _dark: '#eef8f7' } },
          muted: { value: { _light: '#4b5c62', _dark: '#a9c3c4' } },
        },
        border: {
          DEFAULT: { value: { _light: '#cbd9da', _dark: '#2f4a52' } },
          subtle: { value: { _light: '#e2eaea', _dark: '#243a42' } },
        },
        brand: {
          solid: { value: { _light: '{colors.teal.500}', _dark: '{colors.teal.300}' } },
          contrast: { value: { _light: '#ffffff', _dark: '{colors.navy.900}' } },
          fg: { value: { _light: '#0b6b66', _dark: '{colors.teal.300}' } },
          muted: { value: { _light: '#d5f5f2', _dark: '{colors.navy.600}' } },
          subtle: { value: { _light: '#e9fbfa', _dark: '#0b3a3f' } },
        },
      },
    },
  },
})

export const system = createSystem(defaultConfig, config)
