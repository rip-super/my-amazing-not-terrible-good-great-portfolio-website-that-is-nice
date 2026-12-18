# sahildash.dev

source code for my very own (okay-ish) [website](https://sahildash.dev)

## screenshots

<img width="1151" height="872" alt="home page" src="https://github.com/user-attachments/assets/5132ee26-d4f4-433b-ae5a-a847dc5a725d" />
<img width="881" height="768" alt="screenshot" src="https://github.com/user-attachments/assets/b76c4e42-5f6e-4e6a-8c1d-500498c259fe" />
<img width="1340" height="856" alt="screenshot" src="https://github.com/user-attachments/assets/6a9bb808-4dd0-4440-a952-32ca8e5fc67e" />
<img width="1318" height="841" alt="screenshot" src="https://github.com/user-attachments/assets/669814fe-8fc6-42f5-9498-9c6c59d840be" />
<img width="1045" height="877" alt="screenshot" src="https://github.com/user-attachments/assets/c0740379-dfdf-4170-88e4-2a9411077362" />

## built with

- plain HTML, CSS and JavaScript
- `bg.js` handles the background
- `nav.js` handles navigation between pages (home, `about/`, `projects/`)
- `shared.css` holds styles used across every page, `style.css` is for the home page
- custom fonts live in `fonts/`

## how it was made

i wanted a site that was overall just cleaner/niceer looking than the one i had originall, so i tried my best to use dark themed colors and a bunch of transition animations to try and make it look somewhat decent. the navbar moving around and then eveyrhting fading in was probably the hardest animation to do, since what kept happening was the page content would load and then the nav bar would just fly through that existing content. :P

## running locally

1. clone the repo
```sh
git clone https://github.com/rip-super/sahildash.dev.git && cd sahildash.dev
```
2. open `index.html` in your browser

if anything doesn't load right (fonts, music, etc), run a server and open http://localhost:3000:
```sh
npx serve .
```