<template>
  <header class="top-area">
    <div class="title-bar">
      <span class="mini-brand" aria-hidden="true">
        <svg viewBox="0 0 32 32" fill="none">
          <path d="M8 9.5h16l-1.7 15.2a2 2 0 0 1-2 1.8h-8.6a2 2 0 0 1-2-1.8L8 9.5Z" stroke="currentColor" stroke-width="1.8"/>
          <path d="M7 9.5h18M11 6.5h10" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/>
          <circle cx="13" cy="15" r="1.3" fill="currentColor"/>
          <circle cx="19" cy="20" r="1.3" fill="currentColor"/>
        </svg>
      </span>
      <h1>喝酒摇骰子</h1>
      <span class="title-dots" aria-hidden="true"><i /><i /><i /></span>
    </div>

    <div class="feature-row" aria-label="游戏装饰功能区">
      <div class="feature-item">
        <span class="feature-icon feature-icon--game">
          <svg viewBox="0 0 52 52" fill="none">
            <path d="M9 16h22v22a6 6 0 0 1-6 6H15a6 6 0 0 1-6-6V16Z" fill="url(#beerA)" stroke="#9edcff" stroke-width="1.8"/>
            <path d="M31 21h4a6 6 0 0 1 0 12h-4" stroke="#9edcff" stroke-width="3"/>
            <path d="M7 16c0-3 3-5 6-4 1-5 8-5 10-1 4-2 9 1 8 5H7Z" fill="#eaf9ff"/>
            <path d="M14 23v13M21 23v13" stroke="#d5f3ff" stroke-width="2" stroke-linecap="round" opacity=".7"/>
            <defs><linearGradient id="beerA" x1="9" y1="17" x2="31" y2="43" gradientUnits="userSpaceOnUse"><stop stop-color="#45bce8"/><stop offset="1" stop-color="#1372b6"/></linearGradient></defs>
          </svg>
        </span>
        <span>更多玩法</span>
      </div>

      <div class="feature-item">
        <span class="feature-icon feature-icon--gift">
          <svg viewBox="0 0 52 52" fill="none">
            <path d="M10 21h32v24H10V21Z" fill="url(#giftA)" stroke="#a4e5ff" stroke-width="1.7"/>
            <path d="M7 15h38v10H7V15ZM26 15v30" fill="#25a4dd" stroke="#a4e5ff" stroke-width="1.7"/>
            <path d="M26 15c-8 0-13-2-12-6 1-5 9-1 12 6Zm0 0c8 0 13-2 12-6-1-5-9-1-12 6Z" fill="#e9faff" stroke="#8ddcff" stroke-width="1.4"/>
            <path d="m36 29 1.6 3.3 3.7.5-2.7 2.6.6 3.7-3.2-1.8-3.3 1.8.7-3.7-2.7-2.6 3.7-.5L36 29Z" fill="#ffe783"/>
          </svg>
        </span>
        <span>每日福利</span>
      </div>

      <div class="feature-item">
        <span class="feature-icon feature-icon--share">
          <svg viewBox="0 0 52 52" fill="none">
            <path d="M13 28v12a4 4 0 0 0 4 4h20a4 4 0 0 0 4-4V25" stroke="#a8e5ff" stroke-width="3" stroke-linecap="round"/>
            <path d="M12 27c0-10 8-16 19-16V5l11 10-11 10v-6c-8 0-13 3-13 8" fill="url(#shareA)" stroke="#b8eaff" stroke-width="2" stroke-linejoin="round"/>
            <defs><linearGradient id="shareA" x1="15" y1="10" x2="39" y2="29" gradientUnits="userSpaceOnUse"><stop stop-color="#69cdf1"/><stop offset="1" stop-color="#228cc9"/></linearGradient></defs>
          </svg>
        </span>
        <span>邀请好友</span>
      </div>
    </div>
  </header>
</template>
