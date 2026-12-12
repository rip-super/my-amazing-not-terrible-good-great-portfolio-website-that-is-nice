Exports from MuseScore for the /music page. Each score needs three things, named after its id
(the id is the one used in the SCORES list in music/index.html):

  <id>.mp3          audio
  <id>-1.svg, ...   one SVG per page of the score
  <id>.spos         when and where every note is: this moves the bar and turns the pages

From the project folder, with MuseScore 4 installed (mscore on the PATH):

  mscore -o music/scores/<id>.mp3   ~/Documents/MuseScore4/Scores/<name>.mscz
  mscore -o music/scores/<id>.svg   ~/Documents/MuseScore4/Scores/<name>.mscz
  mscore -o music/scores/<id>.spos  ~/Documents/MuseScore4/Scores/<name>.mscz

Re-run all three after editing a score so the audio, pages and timings stay in sync.
