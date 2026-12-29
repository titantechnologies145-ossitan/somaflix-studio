import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  server: { port: 5174 },
  build: {
    rolldownOptions: {
      output: {
        codeSplitting: {
          groups: [
            {
              name: 'react-vendor',
              test: /[\\/]node_modules[\\/](?:react|react-dom|scheduler)[\\/]/,
              includeDependenciesRecursively: false,
            },
            {
              name: 'tiptap-vendor',
              test: /[\\/]node_modules[\\/](?:@tiptap|@prosemirror|prosemirror-[^\\/]+)[\\/]/,
              includeDependenciesRecursively: false,
            },
            {
              name: 'supabase-vendor',
              test: /[\\/]node_modules[\\/]@supabase[\\/]/,
              includeDependenciesRecursively: false,
            },
          ],
        },
      },
    },
  },
});