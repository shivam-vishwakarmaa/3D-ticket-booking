# SeatStorm

A concert ticket site where you see the stage from your exact seat before you book it. Find a concert, pick any seat in a 3D arena, and the camera flies down and sits you in it.

**[Try it live](https://shivam-vishwakarmaa.github.io/3D-ticket-booking/)**

| Find a concert | Pick a seat |
|---|---|
| ![A list of concerts with search and filters](docs/concerts.png) | ![The arena, with every seat coloured by price](docs/arena.png) |
| **See the view from it** | **Keep your tickets** |
| ![The stage seen from section 103](docs/seat.png) | ![A list of tickets](docs/tickets.png) |

There is no backend to set up. A small server for each concert runs inside the browser, sells seats to simulated buyers, and is shared by every open tab. All venues and artists are invented, and nothing is really sold.

## Things to try

1. **Sit down.** Choose a concert and click any seat, then drag to look around.
2. **Compare two seats.** The screen splits, and a sentence sums up what the extra money buys.
3. **Fight yourself for a seat.** Open two tabs side by side and hold the same seat in both. Only one gets it.
4. **Break the network.** Lose half of the messages, shuffle the rest, and hold some seats. Then go offline, hold one more, and come back.
5. **Put the mouse away.** Everything also works with only a keyboard, through *Browse by section*.

| Two seats compared | A broken network |
|---|---|
| ![A split screen with the view from two seats](docs/compare.png) | ![Four seats being held while half of the messages are lost](docs/network.png) |

## Run it

Requires Node.js 22.12 or newer.

```bash
npm install
npm run dev
```

| Command | What it does |
|---|---|
| `npm run dev` | Starts the development server |
| `npm test` | Runs the unit tests |
| `npm run test:e2e` | Builds the app and tests it in a real browser |
| `npm run typecheck` | Checks types |
| `npm run build` | Checks types and builds for production |
| `npm run preview` | Serves the production build |

The browser tests use Edge on Windows. On other systems, run `npx playwright install chromium` once first.

## How it works

```mermaid
flowchart LR
  subgraph Tab
    UI[Pages and the 3D scene] <--> Store[Booking store]
    Store <--> Chaos[Broken network]
  end
  Chaos <--> Server
  Other[Other tabs] <--> Server
  subgraph SharedWorker
    Server[Seat server] <--> DB[(IndexedDB)]
    Buyers[Simulated buyers] --> Server
  end
```

### Drawing 47,558 seats smoothly

- Each section is one *instanced* draw call: the chair is sent to the graphics card once and repeated.
- Chairs further than 45 metres away are drawn with 4 triangles instead of 18, and sections out of view are skipped.
- Nothing is drawn while nothing changes, so an idle page costs no battery.
- Slow devices get a lower resolution while the camera moves, and a sharp picture when it stops.

| Measured on the 28,304-seat arena | Before | After |
|---|---|---|
| Triangles per frame | 697,346 | 131,266 |
| Phone-sized screen without a graphics card | about 4 frames per second | about 20 |

A laptop with integrated Intel graphics holds 60 frames per second in all three venues.

### Never losing or doubling a booking

- **Holding is instant.** A seat shows as yours at once, and is undone with an explanation if someone else was first.
- **Booking is not.** It waits for the server, because taking a ticket back would be far worse than waiting.
- **Retries are safe.** Every request has a number. The server answers a repeated number again without acting on it again.
- **Order is restored.** Updates are numbered too. Early ones wait for the missing one, and if it never comes the app asks for a fresh copy.
- **Refreshing is safe.** Held seats, their countdown and tickets come back.

### Pages without a router library

The address alone decides what is shown, including the search, the filters and the sort order. So refreshing, the Back button and shared links all work without extra code. A link can even point at the view from one seat.

### Usable without seeing the 3D scene

A canvas is only a picture to a screen reader, so there is a second way to choose a seat: a map of each section, made of real buttons that say "Row C, Seat 15, free". It is a single Tab stop, with the arrow keys moving inside it. Without 3D support, the rest of the app keeps working.

### Adding a concert or a venue

A concert is one object in [`src/concerts/concerts.ts`](src/concerts/concerts.ts). Its poster is drawn by code, and appears both on its card and on the stage screens in 3D.

A venue is one object in [`src/venue/venues.ts`](src/venue/venues.ts). Its seats, stands, prices, camera and section maps all follow from those numbers.

## Tests

- **Unit tests** cover searching, routing, the seat layout, prices, view scores, booking rules and server.
- **Storm tests** connect the real app code to the real server through a network that loses half of the messages, while pressing buttons and refreshing at random. Afterwards both must agree, with every ticket accounted for.
- **Browser tests** cover searching, booking by keyboard, cancelling, two people racing for a seat, going offline, phones, and automatic accessibility checks.

The storm tests found bugs that nothing else did. One example is losing tickets when the page was refreshed twice in quick succession.

## Project layout

| Folder | What is inside |
|---|---|
| `src/pages` | The concerts, one concert, and your tickets |
| `src/concerts` | The concerts, their posters, search and sorting |
| `src/venue` | Seat positions, prices, view scores and search, with no React or Three.js |
| `src/scene` | The 3D scene and camera |
| `src/booking` | The booking store, retries and the broken network |
| `src/server` | The seat server that runs in a worker |
| `src/components` | Panels, dialogs and the section map |
| `e2e` | Browser tests |

## Known limits

- The server lives in one browser, so two people on different computers could both book the same seat. [Using a real backend](#using-a-real-backend) lists what is missing.
- Tickets belong to one browser tab and are forgotten when it closes. There are no accounts.
- In browsers without `SharedWorker`, each tab gets a server of its own.
- Accessibility has been checked with a keyboard and automatic tools, but not yet with a screen reader.

## Using a real backend

The app only talks to the server through `connectToServer` in `src/booking/connection.ts`, so that is where a network connection would go. The app already undoes a hold when the server refuses it, and safely repeats lost requests. These parts would be new:

- **A shared server and database.** A unique constraint on concert and seat would stop the same seat from being sold twice, even with several servers running.
- **Accounts**, so that tickets belong to a person and not to a browser tab.
- **A countdown based on the server's clock.** It uses the device's clock today, which is only safe because the server runs on the same device.

## Built with

React, TypeScript, Vite and Three.js (through React Three Fiber). Tested with Vitest, Playwright and axe.
