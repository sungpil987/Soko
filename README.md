# 푸시 디포 · Push Depot

옛 휴대폰 푸쉬푸쉬에서 영감을 받은 오프라인 소코반 퍼즐입니다. 일꾼으로 파란 구슬을 밀어 모든 금색 목표에 놓으세요.

## 1.1.0 변경 사항

- 총 144개 스테이지와 8개 구역을 제공합니다. 구슬 수, 최소 밀기 횟수, 구슬 간 순서 제약과 탐색 복잡도를 바탕으로 난이도 순서가 올라갑니다.
- 방향키를 바꿀 때 가장 최근 손가락만 입력을 담당합니다. 누른 채 방향을 바꾸거나 다른 조작 버튼을 눌러도 이전 반복 입력이 남지 않습니다.
- 구역별 스테이지 선택과 별 기록, 최대 1,200회 되돌리기를 지원합니다. 앱을 닫을 때 활성 스테이지의 최근 600회 기록을 저장합니다.
- 1.0.0의 스테이지, 기록, 설정과 진행 중인 게임을 새 순서에 맞춰 자동 이전합니다.

## 플레이

방향키를 누르거나 길게 누르고, 누른 채 다른 방향으로 슬라이드할 수 있습니다. 게임 판 스와이프와 빈칸 터치 이동도 지원합니다. 구슬은 한 번에 하나만 밀 수 있고 당길 수 없습니다. 설정에서 효과음, 진동, 이동 애니메이션을 조절할 수 있습니다.

## Android 빌드

JDK 17, Android SDK Platform 35와 Build Tools 35.0.0이 필요합니다. Android Studio에서는 Gradle 8.9를 사용합니다.

~~~sh
node tools/test-pad.js
node tools/test-progress.js
node tools/test-engine.js
bash tools/build-apk.sh
~~~

CLI APK는 build/cli/PushDepot-1.1.0.apk에 생성됩니다. Android Studio에서는 gradle :app:assembleRelease로도 빌드할 수 있습니다. GitHub Actions의 Build Android APK에서도 모바일 화면 테스트와 빌드를 실행하고 apk 폴더에 결과를 저장합니다.

APK는 개인 테스트용 공개 키로 서명합니다. 1.0.0과 같은 키를 사용하므로 덮어쓰기 설치가 가능합니다. 공개 배포나 Play Store 출시 전에는 본인만 보관하는 릴리스 키로 교체하세요. 키를 바꾸면 기존 앱을 바로 업데이트할 수 없습니다.

## 스테이지 제작

- app/src/main/assets에 게임 규칙, 그래픽, UI, 스테이지와 저장 이전 코드가 있습니다.
- tools/generate-campaign.js --assemble은 저장된 원본과 확장 자료를 정렬해 스테이지 파일을 다시 만듭니다.
- tools/generate-campaign.js --generate는 고정 시드로 확장 자료까지 다시 생성합니다. 기기에 따라 수 분 걸릴 수 있습니다.
- tools/test-engine.js는 144개 스테이지의 풀이 가능 여부, 최소 밀기 횟수, 중복과 난이도 순서를 검사합니다.
- tools/test-pad.js와 tools/test-progress.js는 방향 입력과 이전 저장 기록을 검사합니다.

별 3개는 최소 밀기 횟수에 2회 이내이고 이동 횟수가 max(12, 최소 밀기 × 5 + 8) 이내일 때 받습니다. 별 2개는 최소 밀기 횟수에 6회 이내입니다. 나머지 완료 기록은 별 1개입니다.
