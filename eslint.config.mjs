import { defineConfig, globalIgnores } from 'eslint/config'
import obsidianmd from 'eslint-plugin-obsidianmd'

export default defineConfig([
  globalIgnores(['node_modules', 'dist', 'tests', 'eslint.config.mjs']),
  ...obsidianmd.configs.recommended,
  {
    files: ['main.js'],
    languageOptions: {
      sourceType: 'commonjs',
      globals: { module: 'readonly', require: 'readonly' },
      parserOptions: { projectService: { allowDefaultProject: ['main.js'] } }
    }
  }
])
