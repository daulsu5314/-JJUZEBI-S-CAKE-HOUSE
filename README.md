# 쮸제비의 케이크 하우스 (JJUZEBI'S CAKE HOUSE)

쮸제비의 12월 12일 생일을 기념하는 팬메이드 케이크 만들기·꾸미기 웹게임입니다.
HTML, CSS, JavaScript(ES 모듈)만으로 만들었고 빌드 과정, 백엔드, 유료 API가 없습니다.

## 1. 실행 방법

데이터(JSON)를 `fetch`로 불러오기 때문에 `index.html`을 더블클릭(file://)하면 열리지 않습니다. 아래 중 하나로 **로컬 서버**를 켜 주세요.

```bash
# 방법 A: Python
cd jjuzebi-cake-house
python3 -m http.server 8000
# 브라우저에서 http://localhost:8000

# 방법 B: Node
npx serve .
```

VS Code를 쓴다면 "Live Server" 확장으로 `index.html`을 열어도 됩니다.

## 2. 폴더 구조

```
index.html            게임 화면(모든 스크린)
css/style.css         디자인 (PC 1024×768 / 모바일 세로 540×960)
js/
  main.js             부팅: JSON → 이미지 미리 불러오기 → 폰트 → 시작
  game.js             화면 흐름: 메인, 모드, 주문서, 반죽, 오븐, 포장, 평가, 파티, 사진, 도감, 설정
  editor.js           꾸미기 작업대 (선택·이동·크기·회전·반전·복제·레이어·짤주머니·손글씨·실행 취소)
  render.js           케이크 렌더러 (작업대·평가·파티·저장 이미지가 모두 같은 함수 사용)
  logic.js            주문 생성·판정, 평가 점수, 칭호 미션
  paint.js            배경 테마, 사진 프레임, 기념사진 합성
  char.js             쮸제비 캐릭터 (표정, 눈 깜빡임, 말풍선)
  audio.js            배경음악·효과음 (내장 8비트 신시사이저 또는 음원 파일)
  store.js            저장 (작업 복구·칭호: localStorage / 도감: IndexedDB)
  state.js, util.js   공용 상태와 도구
data/                 재료·캐릭터·대사·테마·주문·미션·사운드 설정 (JSON)
assets/
  characters/         쮸제비 표정 이미지 (PNG)
  toppings/           과일·디저트 토핑 (SVG)
  decorations/        장식·캐릭터 장식 (SVG/PNG)
  ingredients/        반죽 재료 (SVG)
  ui/                 메뉴 아이콘, 요리사 모자 등
  sounds/             (선택) 직접 준비한 음원을 넣는 곳
  cakes, cream, candles, backgrounds, frames
                      케이크·크림·초·배경·프레임은 코드로 그려서 지금은 비어 있습니다.
                      나중에 이미지 버전을 쓰고 싶을 때 쓰는 자리예요.
```

## 3. 이미지 교체 방법

### 쮸제비 캐릭터
- `assets/characters/` 안의 파일을 **같은 이름으로 덮어쓰면** 바로 바뀝니다.
- 다른 이름을 쓰려면 `data/character.json`의 `expressions` 경로를 고치세요.

| 키 | 쓰이는 곳 |
|---|---|
| `idle` | 기본 무표정 (메인, 작업대, 반죽·오븐 화면) |
| `happy` | 기뻐하기 / 눈 감고 웃기 / 박수 |
| `surprised` | 당황 (토핑 과다, 히든 이벤트) |
| `disappointed` | 실망 (C등급) |
| `eating` | 케이크 먹는 모션 (평가) |
| `sleeping` | 30초 방치 시 잠들기 |
| `party` | 생일파티, 기념사진 |
| `chef_cake`, `chef_whisk` 등 | 주문서, 모드 선택 |

- `idle`은 눈 깜빡임용으로 `blink`(눈 감은 모습) 한 장을 더 씁니다. `src`와 **같은 크기**여야 하고, 필요 없으면 `blink` 줄을 지우면 됩니다.
- 요리사 모자, 하늘색 앞치마, 귀 리본은 기본 표정 위에 덧씌우는 소품이라 설정에서 켜고 끌 수 있습니다. 위치와 크기는 `data/character.json`의 `accessories`(idle 이미지 대비 %)에서 조정하고, 새 소품도 같은 형식으로 한 줄 추가하면 설정에 자동으로 나타납니다.

## 4. 새 토핑 추가 방법

1. 이미지를 `assets/toppings/`(또는 `assets/decorations/`)에 넣습니다. 투명 배경 PNG나 SVG를 권장해요.
2. `data/toppings.json`에서 원하는 카테고리의 `items`에 한 줄을 추가합니다.

```json
{ "id": "mango", "name": "망고", "src": "assets/toppings/mango.png", "size": 56, "tags": ["fruit"] }
```

- `size`: 케이크 위에 처음 놓일 때의 가로 크기(px)
- `tags`: `fruit`(맛 평가), `strawberry`(딸기 부자 미션), `choco`, `jjuzebi`(쮸제비 장식) 등 이벤트 판정용 (선택)
- 카테고리를 새로 만들려면 `categories`에 `{ "id", "name", "panel": "topping" 또는 "deco", "items": [] }`를 추가하세요.

새로고침하면 메뉴에 자동으로 나타나고, 9개(모바일 10개)가 넘으면 페이지가 자동으로 생깁니다.

## 5. 그 밖에 바꿀 수 있는 것

- **테마**: `data/themes.json`에 색상 한 세트를 추가 (pattern: dots, snow, stars, hearts, clouds, birthday)
- **주문**: `data/orders.json`의 `patterns`
- **대사**: `data/character.json`의 `lines`, `data/dialogues.json`
- **음원**: mp3/wav를 `assets/sounds/`에 넣고 `data/sounds.json`에 경로를 적으면 내장 신시사이저 대신 그 파일을 재생합니다. 사용 권한이 있는 음원만 넣어 주세요. 현재 배경음악과 효과음은 코드로 직접 만든 소리이고, 생일파티의 축하 멜로디는 저작권이 끝난 "Happy Birthday to You"입니다.

## 6. 배포 방법

### GitHub Pages
1. 이 폴더 전체를 GitHub 저장소에 올립니다 (`index.html`이 저장소 최상단에 오도록).
2. 저장소 **Settings → Pages** → Source를 `Deploy from a branch`, 브랜치 `main` / 폴더 `/ (root)`로 저장합니다.
3. 1~2분 뒤 `https://<아이디>.github.io/<저장소>/`에서 플레이할 수 있어요.

### Vercel
1. vercel.com에서 **Add New → Project**로 저장소를 가져옵니다.
2. Framework Preset은 `Other`, Build Command와 Output Directory는 비워 둡니다.
3. Deploy를 누르면 끝입니다. (CLI: 폴더에서 `npx vercel`)

모든 경로가 상대 경로라 하위 폴더 주소에서도 그대로 작동합니다.

## 7. 참고

- 폰트: Google Fonts의 Jua(기본), Gaegu, Yeon Sung, Do Hyeon, Hi Melody를 불러옵니다. 인터넷이 없으면 시스템 폰트로 대신 보여요.
- 데이터는 플레이어의 브라우저에만 저장됩니다. 다른 기기와 공유되지 않고, 브라우저 데이터를 지우면 사라집니다.
- 키보드: `Delete` 선택 삭제, `Ctrl+Z` / `Ctrl+Y` 실행 취소 / 다시 실행, 마우스 휠로 크기(Shift+휠로 회전).
- 팬메이드 비상업 프로젝트입니다. 쮸제비 캐릭터의 권리는 원저작자에게 있습니다.
