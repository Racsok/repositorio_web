import { access, readdir, readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));
const projectsDir = join(root, 'src/content/projects');
const distDir = join(root, 'dist');

const failures = [];
const checks = [];

function check(condition, message) {
  checks.push(message);
  if (!condition) failures.push(message);
}

function escapeHtml(value) {
  return value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

function readFrontmatterField(frontmatter, field) {
  const match = frontmatter.match(new RegExp(`^${field}:\\s*"([^"]+)"`, 'm'));
  return match?.[1];
}

const files = (await readdir(projectsDir)).filter((file) => file.endsWith('.md'));
check(files.length > 0, 'Hay al menos un proyecto en src/content/projects');

const projects = [];

for (const file of files) {
  const content = await readFile(join(projectsDir, file), 'utf8');
  const frontmatter = content.match(/^---\n([\s\S]*?)\n---/)?.[1] ?? '';

  const lang = readFrontmatterField(frontmatter, 'lang');
  const title = readFrontmatterField(frontmatter, 'title');
  const repoUrl = readFrontmatterField(frontmatter, 'repoUrl');

  check(Boolean(lang), `${file} define el campo lang`);
  check(Boolean(title), `${file} define el campo title`);
  check(Boolean(repoUrl), `${file} define el campo repoUrl`);
  check(
    !repoUrl || !repoUrl.includes('tu-usuario'),
    `${file} no usa la URL de ejemplo "tu-usuario"`,
  );

  if (lang && title) projects.push({ file, lang, title, repoUrl });
}

const languages = new Map([
  ['es', { page: 'index.html', projects: [] }],
  ['en', { page: 'en/index.html', projects: [] }],
]);

for (const project of projects) {
  const language = languages.get(project.lang);
  check(Boolean(language), `${project.file} usa un idioma soportado (es/en)`);
  language?.projects.push(project);
}

for (const [lang, language] of languages) {
  check(
    language.projects.length > 0,
    `La versión "${lang}" tiene al menos un proyecto`,
  );

  const pagePath = join(distDir, language.page);
  let html;

  try {
    html = await readFile(pagePath, 'utf8');
  } catch {
    console.error(`No existe ${pagePath}. Ejecuta "npm run build" antes de las pruebas.`);
    process.exit(1);
  }

  for (const project of language.projects) {
    check(
      html.includes(escapeHtml(project.title)),
      `La página "${lang}" muestra el proyecto "${project.title}"`,
    );
  }

  check(
    !html.includes('tu-usuario'),
    `La página "${lang}" no contiene la URL de ejemplo "tu-usuario"`,
  );
  check(
    !html.includes('proyecto-1'),
    `La página "${lang}" no conserva restos de "proyecto-1"`,
  );
}

try {
  await access(join(distDir, 'cv.pdf'));
  check(true, 'El CV está disponible en dist/cv.pdf');
} catch {
  check(false, 'El CV está disponible en dist/cv.pdf');
}

for (const message of checks) console.log(`✓ ${message}`);

if (failures.length > 0) {
  console.error(`\n${failures.length} prueba(s) fallaron.`);
  process.exit(1);
}

console.log(`\n${checks.length} prueba(s) pasaron.`);
