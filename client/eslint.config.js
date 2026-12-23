import js from '@eslint/js'
import globals from 'globals'
import reactHooks from 'eslint-plugin-react-hooks'
import reactRefresh from 'eslint-plugin-react-refresh'
import tseslint from 'typescript-eslint'
import { defineConfig, globalIgnores } from 'eslint/config'

export default defineConfig([
  globalIgnores(['dist', 'public']),
  {
    files: ['**/*.{ts,tsx}'],
    extends: [
      js.configs.recommended,
      tseslint.configs.recommended,
      reactHooks.configs.flat.recommended,
      reactRefresh.configs.vite,
    ],
    languageOptions: {
      ecmaVersion: 2020,
      globals: globals.browser,
    },
  },
  {
    // 컴포넌트와 스타일·훅·라우터를 한 파일에 두는 곳. 개발 중 화면이 통째로 새로고침될 뿐 동작에는 영향이 없다
    files: ['src/ui/**', 'src/app/provider/**', 'src/routes/index.tsx'],
    rules: { 'react-refresh/only-export-components': 'off' },
  },
])
