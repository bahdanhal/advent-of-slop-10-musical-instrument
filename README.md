# Труба

Вэб-інструмент для [Advent of AI Slop, дзень 10](https://advent-of-slop.quesma.com/). Дазволь доступ да мікрафона, злёгку сцісні вусны і выдыхні, каб яны завібравалі. Труба паўтарае вышыню і дынаміку гудзення і рухаецца падчас гульні. Кнопка «Запісаць» запісвае сінтэзаваны гук, які можна праслухаць на гэтай старонцы.

Мікрафон і запіс працуюць у браўзеры. Для гульні раім навушнікі.

## Як зроблена

- Codex, мадэль GPT-6.2 Sol. На момант падрыхтоўкі README журнал сесіі паказваў 979,723 уваходных токенаў (955,008 з кэша) і 10,942 выходных токенаў для этапу распрацоўкі. Токены генерацыі выявы ў гэты падлік не ўваходзяць.
- Web Audio вызначае вышыню і сілу гудзення і сінтэзуе тэмбр трубы. Прэв'ю — скрыншот гатовай старонкі.

## Крыніцы

- Выява трубы створана ўбудаваным OpenAI ImageGen і захавана ў `public/trumpet.webp`. Гук сінтэзуецца на старонцы.

  > Photorealistic studio product photograph, isolated single complete classic golden brass B-flat trumpet, viewed from the side and slightly above (camera elevation about 18 degrees so the tops of all three piston valves are visible). Mouthpiece on the left, bell on the right, with a little depth so the lip of the bell is visible. Horizontal composition, all parts visible with breathing room, instrument fills the width; naturally warm amber reflections and fine patina. Genuine transparent background, clean cutout suitable for animating this trumpet in a browser. No person, no hands, no stand, no text, no marks, no floor or cast shadow.
- Аснова — [шаблон Advent of AI Slop](https://github.com/QuesmaOrg/advent-of-slop-template).

## Лакальны запуск

`pnpm install` і `pnpm dev`. Каманда `pnpm build` правярае тыпы і збірае старонку для GitHub Pages.
