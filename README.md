<p align="center"><img src="docs/logo.png" width="112" alt="Lyceum logo: three books on a shelf"></p>

<h1 align="center">Lyceum</h1>
<p align="center">Your timetable, homework, notes, results and study in one place, synced with Compass.<br>Free, and made by Swifty.</p>

---

## Download

Go to **[Releases](../../releases/latest)** and download the file for your computer:

| Computer | File to download |
|---|---|
| **Mac** (Apple silicon or Intel) | `Lyceum-x.x.x-Mac.dmg` |
| **Windows** | `Lyceum-x.x.x-Windows-Setup.exe` |
| **Linux** | `Lyceum-x.x.x-Linux.AppImage` (works on most), or the `.deb` for Ubuntu and Debian |

### Installing

- **Mac:** open the `.dmg` and drag Lyceum into Applications. Lyceum isn't signed with a paid Apple certificate, so the first time, **right-click Lyceum in Applications and choose Open**, then Open again. If macOS says the app "is damaged", open Terminal and run `xattr -cr /Applications/Lyceum.app`, then open it again.
- **Windows:** run the setup file. If Windows SmartScreen says "Windows protected your PC", click **More info**, then **Run anyway**.
- **Linux:** for the AppImage, right-click it, open Properties, allow it to run as a program, then double-click it. For the `.deb`, run `sudo apt install ./Lyceum-*.deb`.

### iPhone and iPad

Apple only allows App Store apps on iPhone, and a store listing costs money every year, so Lyceum runs from your Home Screen instead. It works just like an app, with notifications too:

1. Open **https://mylyceum.pages.dev** in **Safari**.
2. Tap the **Share** button, then **Add to Home Screen**.
3. Open Lyceum from your Home Screen and sign in with the same username and password as on your laptop.

Your notes and tasks sync between your phone and laptop. Compass syncs from the laptop app, and everything it brings in shows up on your phone too.

## Getting started

1. Open Lyceum and choose **New here? Make an account**. You need an **invite code** from the friend who shared Lyceum with you (they find it in Settings, under Friends).
2. Go to **Settings, Compass sync, Connect**, type your school's Compass address (the part before `.compass.education`), and sign in to Compass in the window that opens. That's it.

## How Compass sync works

- Lyceum opens Compass in its own window and you sign in there, like in a browser. **Lyceum never types, saves or sends your Compass password, and never signs in for you**, so it can't trigger Compass's lock for repeated sign-ins.
- Lyceum then reads your timetable, learning tasks (every task in this school year), results and class teachers with the same read-only requests the Compass website makes. It never changes anything on Compass. Teacher names and photos are read once and remembered; relief teachers (CRTs) are never looked up.
- It syncs gently: when the app opens (if it’s been 4 hours), then every 6 hours on school days and once a day on weekends. That's at most 4 syncs a day, about 8 to 12 requests each, one at a time (never more than 40), with a hard limit of 6 a day built into the app. If Compass ever refuses or shows a locked account, Lyceum stops syncing for 24 hours.
- Each subject gets a **class page** with your teacher, room, next class, tasks, results and resources.
- Reports: in Compass, choose "Download All Semester Reports", then add the ZIP in Lyceum under **Results, Reports**.

## Privacy

Every account is separate. Your friends can't see your things, and you can't see theirs. Lyceum runs on Cloudflare's free plan and has no ads or tracking.

## Free, always

Lyceum is free and will stay free. The downloads are built automatically by GitHub from the code in this repository.

## Building it yourself

You need [Node.js](https://nodejs.org) and [Rust](https://rustup.rs). On Linux, you also need `libwebkit2gtk-4.1-dev`.

```sh
npm install
npm run tauri dev     # run it
npm run tauri build   # make an installer
```

To publish a new version, change the version in `src-tauri/tauri.conf.json` and `src-tauri/Cargo.toml`, then push that commit to the `release` branch. GitHub builds the Mac, Windows and Linux downloads and attaches them to a new release.

<p align="center"><sub>© 2026 Swifty</sub></p>
