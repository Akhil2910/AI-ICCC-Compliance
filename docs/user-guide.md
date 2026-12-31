# User guide

AI-ICCC Khammam compliance monitoring. For officers and site staff. Version 1.0.1.

The app shows where every smart pole and camera of the project is, how far each one has come, whether the 16 compliance checks are met, and who confirmed it.

> The pictures in this guide show made-up example records. The red numbers match the lists below them. The plain green area on the maps stands for the satellite picture, which you will see in the app.

**Contents**

1. [Start and sign in](#1-start-and-sign-in)
2. [Who does what](#2-who-does-what)
3. [Find your way on the map](#3-find-your-way-on-the-map)
4. [Example: one pole from start to approval](#4-example-one-pole-from-start-to-approval)
5. [Example: add a camera](#5-example-add-a-camera)
6. [Example: answer a compliance check](#6-example-answer-a-compliance-check)
7. [Example: software and yearly AI results](#7-example-software-and-yearly-ai-results)
8. [Example: add a report](#8-example-add-a-report)
9. [Example: put your own KML on the map](#9-example-put-your-own-kml-on-the-map)
10. [Settings, for the administrator](#10-settings-for-the-administrator)
11. [On a phone](#11-on-a-phone)
12. [When something does not work](#12-when-something-does-not-work)

## 1. Start and sign in

The computer needs Node.js 20.19 or newer, free from [nodejs.org](https://nodejs.org). On Windows, double-click `start-windows.bat`. A black window opens and then the app opens in the browser at `http://localhost:4310`. The very first start takes a few minutes. Keep the black window open while you work; closing it stops the app.

![Sign-in page](images/01-sign-in.jpg)

Type your email and password. The first start makes one password for all starting logins and saves it in the file `PASSWORD.txt` inside the `storage` folder. Note it down, then delete the file.

## 2. Who does what

Every "yes" passes two officers before it counts as approved: the PIU checks it, then the PDMC approves it.

| Who | Starting login | Can do |
|---|---|---|
| Brihaspati (contractor) | `brihaspati@iccc.local` | Add poles, cameras and reports; tick stages; add photos |
| PIU of a ULB | `piu.suryapet@iccc.local` and so on, see below | Record and check entries of that ULB |
| PIU Khammam, the hub | `piu.khammam@iccc.local` | The same for Khammam, and also software and project-wide checks |
| PDMC at NIUM | `pdmc@iccc.local` | Approve entries and pole places; add reports and map layers |
| Administrator | `admin@iccc.local` | Correct records, delete points, map layers, settings. Cannot approve entries |
| Viewer | `viewer@iccc.local` | See everything, change nothing |

Every ULB has its own PIU login. After `piu.` comes the name of the ULB in small letters without spaces, then `@iccc.local`:

`choppadandi`, `dornakal`, `edulapuram`, `huzurabad`, `huzurnagar`, `jammikunta`, `jangaon`, `kalluru`, `karimnagar`, `kesamudram`, `khammam`, `kodad`, `madhira`, `mahabubabad`, `maripeda`, `narsampet`, `neredcherla`, `parakala`, `sattupalli`, `stationghanpur`, `suryapet`, `thirumalagiri`, `thorrur`, `warangal`, `wardhannapet`, `wyra`

Three rules hold for everyone:

- A "yes" cannot pass without a photo or document.
- Nobody can check or approve an entry that they recorded themselves.
- Changing an approved entry sends it through both officers again.

## 3. Find your way on the map

![Home screen with the map of 26 ULBs](images/02-map.jpg)

1. **Progress of the project.** Dark green is approved. Light green is recorded and still waiting for an officer.
2. **Find a ULB** by its name or district, or click it in the list.
3. **Layers.** Switch poles, cameras, network and boundaries on or off, and choose the background.
4. **Click a name or its area** on the map to open that ULB.
5. **To do** shows what is waiting for you.

Poles are diamonds and cameras are circles. The colour is the stage; the list of colours is under Layers.

| Background | Shows |
|---|---|
| Google satellite | Google's sharp pictures. Appears only after a Google Maps key is saved |
| Satellite with streets | A free, coarse satellite picture, with roads and names inside the ULBs |
| Street map | A plain street map inside the ULBs |
| Satellite only | The free picture alone |

Opening a ULB shows this:

![Suryapet with its poles, cameras and network](images/03-ulb.jpg)

1. **Poles and cameras by stage** in this ULB.
2. **Connected to Khammam:** tick it when the network link of the ULB works, and add the test report.
3. **Compliance checks** of this ULB.
4. **Switch the list** between poles and cameras. Click one to open it.
5. **Add** a pole or a camera. You see this button only if your login may add points here.

## 4. Example: one pole from start to approval

A new pole stands at the east gate of the Rythu Bazaar in Suryapet. Its foundation is ready.

### Step 1. Brihaspati adds the pole

Open **Suryapet** and click **Add a smart pole**.

![Form for a new smart pole](images/04-add-pole.jpg)

1. **Position.** Click the place on the map, drag the red pin, use **Use my location** at the site, or type latitude and longitude. The app finds the ULB by itself.
2. **ID, place name and area.** Each ID can be used only once. Example: `SP-SRP-07`, "Rythu Bazaar, east gate", "Ward 12".
3. **Units fitted.** Tick what this pole carries.
4. **Save.**

The pole appears as a grey diamond, "Suggested place". The PDMC or the administrator opens it and clicks **Approve this place**. If someone later moves the pole, the place has to be approved again.

### Step 2. Brihaspati ticks the stage and adds a photo

![Ticking a stage with comment and photo](images/05-tick-photo.jpg)

1. **Tick** "Foundation laid".
2. **Write a comment** if it helps: "M25 concrete, cured 7 days". Click **Save**.
3. **Add photo.** JPG, PNG, WebP or PDF, up to 15 MB. The photo belongs to this tick.
4. The mark now says **Waiting for PIU**.

A stage counts only when the stages before it are ticked. "Pole erected" without "Foundation laid" shows a warning and is not counted.

### Step 3. The PIU checks it

![To do list of the PIU](images/06-piu-todo.jpg)

1. Open **To do**.
2. Click the name to see the pole and its photo.
3. **Mark as checked** if it is right. It moves on to the PDMC.
4. **Return** if something is wrong, and say what has to be corrected.

### Step 4. The PDMC approves or returns it

![The PDMC looks at the proof](images/07-pdmc-approve.jpg)

1. The mark says **Waiting for PDMC**.
2. Click the photo to see it in full size.
3. **Approve** finishes the entry.
4. **Return** sends it back with a reason.

In this example the PDMC returns it: "Photo must show the bolts and the base plate."

### Step 5. Brihaspati corrects it

![A returned entry in the To do list](images/08-returned.jpg)

1. The entry is back in the To do list of the person who recorded it, marked **Returned**.
2. The reason is shown.

Open the pole, change the comment, add the new photo and click **Save**, or **Send again** if only a photo was added. It then goes to the PIU and the PDMC once more.

### Step 6. Everything stays in the history

![History of the pole](images/09-history.jpg)

1. Open **History** at the bottom of the pole. Each step has a name and a time.

## 5. Example: add a camera

Open the ULB, choose **Cameras**, then click **Add a camera**. Position, ID, place and area work as for a pole.

![Form for a camera](images/10-add-camera.jpg)

1. **Existing or new**, and the **type of camera**: box, PTZ, dome, bullet, number plate (ANPR) or other. Choose "On pole" for a camera that sits on a smart pole.
2. **Purpose it serves.** Tick all that apply.
3. **STQC certificate number.** For new cameras. Check 10 counts the ones without it.

After saving, tick **Installed**, **Connected** and **Working**, each with its photo. "Working" is confirmed once. The app does not watch the camera live.

## 6. Example: answer a compliance check

There are 16 checks under 12 reforms. Checks 9 to 12 fill themselves from the works records. Checks 5, 6, 7 and 16 are answered once for the project. The others are answered for each ULB.

Open **Checks**, choose the ULB at the top right, and click **Open** beside the check.

![Answering check 3 for Suryapet](images/12-checks.jpg)

1. **Answer** Yes, Not yet or Not applicable. "Not applicable" needs a comment that says why.
2. **Comment**, for example "Meeting held with the self-help group federation on 12 December".
3. **Add photo or PDF.** Check 3 needs a document with pictures.
4. **Save.** An answer by the contractor goes to the PIU first. An answer by the PIU goes straight to the PDMC.

With "All ULBs, counted" at the top, each check shows how many of the 26 ULBs say yes.

## 7. Example: software and yearly AI results

Open **Software** and choose an item. Applications and AI functions have the ticks **Built** and **In use**. The two command centres have **Built** and **Working**. Add a screenshot or report to each tick. They are checked by the PIU of Khammam and approved by the PDMC.

An AI function also has a table of results. Say Revenue Analytics should raise property tax collection in one ULB:

![Yearly results of an AI function](images/11-ai-results.jpg)

1. **Baseline:** the value before the AI starts, here Rs 10 crore. Add it with **Add a measure and its baseline**, and say whether higher or lower is better.
2. **From baseline** and **From year before** are worked out by the app: 12 is 20% better than 10, and 13.5 is 35% better.
3. **Add value** every year, with its source in the comment. **Add proof** for the report behind it.

A baseline can be changed only with a reason, and the old value stays in the history. These results are not approved in two steps; the history shows who entered them.

## 8. Example: add a report

Open **Reports** and click **Add a report**.

![Form for a report](images/13-reports.jpg)

1. **Kind:** Letter of Acceptance, agreement, bank guarantee, site survey report, handover document, monthly status report, milestone completion report, security clearance certificate or other. Then the date and a title.
2. **File:** a PDF or a photo, up to 15 MB.
3. **Save.** Everyone who can sign in can open it.

## 9. Example: put your own KML on the map

For the PDMC and the administrator. Under **Layers**, click **Upload or change KML layers**.

![Map layers](images/14-layers.jpg)

1. **Replace with my KML** puts your own district or state boundary in place of the one that comes with the app. **Go back to the first file** undoes it.
2. **Upload a KML**, then choose the file: KML, KMZ or GeoJSON. Wards, roads, fibre routes and survey sites all work. The app says how many shapes it found.
3. **Name and colour** for the list, and whether names show on the map.
4. **Save.** Everyone now sees the layer.
5. Each person can switch a layer on or off for themselves.

An uploaded layer is only a picture on the map. It does not create poles or cameras and is not counted.

## 10. Settings, for the administrator

![Settings](images/15-settings.jpg)

1. **Google Maps key.** Paste the key here to get Google's satellite pictures. Google charges the owner of the key beyond its free limit.
2. **Remove the sample records** before real work starts. Three made-up cameras and one made-up AI result are included for trying the screens. They are marked "Sample" and never counted.

The six suggested poles in Suryapet are not samples. They are places taken from map data and nobody has surveyed them. Correct or delete them after the survey.

## 11. On a phone

When the app runs on a server, open its address in the phone's browser. The map is on top and the details are below. **Use my location** fills in the position, and **Add photo** can open the camera.

![A pole on a phone](images/16-phone.jpg)

## 12. When something does not work

| You see | Do this |
|---|---|
| "The app cannot be reached" | Start `start-windows.bat` again and keep the black window open |
| "The app is already running. Stop it first." | It is open in another window. Use that one, or close it |
| The email or password is not right | Check capital letters. After eight wrong tries, wait 10 minutes |
| The password is lost | Close the black window and double-click `new-password.bat`. All starting logins get one new password, saved in `storage\PASSWORD.txt`. Records stay |
| "This position is outside all 26 ULB boundaries." | Check latitude (about 17 to 18) and longitude (about 79 to 80) |
| "This ID is already used by another point." | Choose another ID, or find the point that has it |
| "No proof has been added yet." | Add a photo or PDF to that same tick, or return the entry |
| "This entry has changed since you opened it." | Someone edited it meanwhile. Look at it again, then decide |
| A wrong photo was added | Add the right one and say so in the comment. Photos cannot be removed on screen yet |
| Your button is missing | Your login may not do this. See [Who does what](#2-who-does-what) |

To stop the app, close the black window or press Ctrl+C twice in it. All records are kept in the `storage` folder. Copy that folder regularly while the app is stopped.
