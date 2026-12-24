import { defineConfig, globalIgnores } from 'eslint/config'
import obsidianmd from 'eslint-plugin-obsidianmd'

export default defineConfig([
  // Lint the assembled plugin, including the complete handwritten source.
  globalIgnores(['node_modules', 'dist', 'src', 'tests', 'eslint.config.mjs']),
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
