/**
 * Copyright 2018 Google Inc. All Rights Reserved.
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *     http://www.apache.org/licenses/LICENSE-2.0
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 */

// If the loader is already loaded, just stop.
if (!self.define) {
  let registry = {};

  // Used for `eval` and `importScripts` where we can't get script URL by other means.
  // In both cases, it's safe to use a global var because those functions are synchronous.
  let nextDefineUri;

  const singleRequire = (uri, parentUri) => {
    uri = new URL(uri + ".js", parentUri).href;
    return registry[uri] || (
      
        new Promise(resolve => {
          if ("document" in self) {
            const script = document.createElement("script");
            script.src = uri;
            script.onload = resolve;
            document.head.appendChild(script);
          } else {
            nextDefineUri = uri;
            importScripts(uri);
            resolve();
          }
        })
      
      .then(() => {
        let promise = registry[uri];
        if (!promise) {
          throw new Error(`Module ${uri} didn’t register its module`);
        }
        return promise;
      })
    );
  };

  self.define = (depsNames, factory) => {
    const uri = nextDefineUri || ("document" in self ? document.currentScript.src : "") || location.href;
    if (registry[uri]) {
      // Module is already loading or loaded.
      return;
    }
    let exports = {};
    const require = depUri => singleRequire(depUri, uri);
    const specialDeps = {
      module: { uri },
      exports,
      require
    };
    registry[uri] = Promise.all(depsNames.map(
      depName => specialDeps[depName] || require(depName)
    )).then(deps => {
      factory(...deps);
      return exports;
    });
  };
}
define(['./workbox-236e92be'], (function (workbox) { 'use strict';

  self.skipWaiting();
  workbox.clientsClaim();
  /**
   * The precacheAndRoute() method efficiently caches and responds to
   * requests for URLs in the manifest.
   * See https://goo.gl/S9QRab
   */
  workbox.precacheAndRoute([{
    "url": "rk-icon-maskable-512-v3.png",
    "revision": "e5d7a9599a7aed8e7069ac03a98375a9"
  }, {
    "url": "rk-icon-512-v3.png",
    "revision": "2456a561d8a53c4fe472543759eed844"
  }, {
    "url": "rk-icon-192-v3.png",
    "revision": "ecd64940a06cf88274273d4c84b53eda"
  }, {
    "url": "rk-apple-touch-v3.png",
    "revision": "6d452ff96397e5425032045b81d197c8"
  }, {
    "url": "pwa-maskable-512x512.png",
    "revision": "e5d7a9599a7aed8e7069ac03a98375a9"
  }, {
    "url": "pwa-512x512.png",
    "revision": "2456a561d8a53c4fe472543759eed844"
  }, {
    "url": "pwa-192x192.png",
    "revision": "ecd64940a06cf88274273d4c84b53eda"
  }, {
    "url": "icon.svg",
    "revision": "884fefd144bfe7ac0a3e279355558bac"
  }, {
    "url": "favicon.ico",
    "revision": "b9906bf3496420d835808abf29ce3ba0"
  }, {
    "url": "authorized-signature.svg",
    "revision": "ea9d8fe5ab608a4b138e60302b846068"
  }, {
    "url": "authorized-signature.png",
    "revision": "a49c21405365479fadad4a6557154fa8"
  }, {
    "url": "apple-touch-icon.png",
    "revision": "6d452ff96397e5425032045b81d197c8"
  }, {
    "url": "app-icon.png",
    "revision": "2456a561d8a53c4fe472543759eed844"
  }, {
    "url": "assets/zap-5ucv_BBb.js",
    "revision": null
  }, {
    "url": "assets/workbox-window.prod.es5-Bd17z0YL.js",
    "revision": null
  }, {
    "url": "assets/web-BUGTBmuh.js",
    "revision": null
  }, {
    "url": "assets/type-pLutIjtz.js",
    "revision": null
  }, {
    "url": "assets/trending-up-dCYFXXhb.js",
    "revision": null
  }, {
    "url": "assets/square-DOaP0GCQ.js",
    "revision": null
  }, {
    "url": "assets/sliders-vertical-DQ4cknse.js",
    "revision": null
  }, {
    "url": "assets/share-2-nSaVPV1x.js",
    "revision": null
  }, {
    "url": "assets/settlementService-xTBetRlZ.js",
    "revision": null
  }, {
    "url": "assets/rotate-ccw-CXyh3qyl.js",
    "revision": null
  }, {
    "url": "assets/rolldown-runtime-B0Z9INg1.js",
    "revision": null
  }, {
    "url": "assets/repeat-CVRYbFJe.js",
    "revision": null
  }, {
    "url": "assets/qr-code-BoudhSSs.js",
    "revision": null
  }, {
    "url": "assets/purify.es-Bvo9QlJ8.js",
    "revision": null
  }, {
    "url": "assets/preload-helper-BZ1Pz5am.js",
    "revision": null
  }, {
    "url": "assets/pen-ByXjIdej.js",
    "revision": null
  }, {
    "url": "assets/pdfExport-DPv7gIzG.js",
    "revision": null
  }, {
    "url": "assets/messService-BoMUpADV.js",
    "revision": null
  }, {
    "url": "assets/jspdf.plugin.autotable-BrAqd2M3.js",
    "revision": null
  }, {
    "url": "assets/jspdf.es.min-BkUWPP5o.js",
    "revision": null
  }, {
    "url": "assets/index.es-BYt8hJgT.js",
    "revision": null
  }, {
    "url": "assets/index-CYLfx9Yl.css",
    "revision": null
  }, {
    "url": "assets/index-79iS9445.js",
    "revision": null
  }, {
    "url": "assets/imageCompressor-Cb5f9-Cl.js",
    "revision": null
  }, {
    "url": "assets/image-B2PiNpAH.js",
    "revision": null
  }, {
    "url": "assets/html2canvas-Kp2qyQdA.js",
    "revision": null
  }, {
    "url": "assets/hisabCardGenerator-CUOFJ6Sr.js",
    "revision": null
  }, {
    "url": "assets/groceryService-CLJYAHvS.js",
    "revision": null
  }, {
    "url": "assets/file-text-kB4z1qCC.js",
    "revision": null
  }, {
    "url": "assets/export-pvgnIUi1.js",
    "revision": null
  }, {
    "url": "assets/expenseService-DH-_jZ3-.js",
    "revision": null
  }, {
    "url": "assets/definitions-h1mIKS9c.js",
    "revision": null
  }, {
    "url": "assets/createLucideIcon-BGuOh7yW.js",
    "revision": null
  }, {
    "url": "assets/circle-question-mark-C-6LcSFT.js",
    "revision": null
  }, {
    "url": "assets/circle-check-big-1Q3i3uf5.js",
    "revision": null
  }, {
    "url": "assets/calendar-CEdt9T90.js",
    "revision": null
  }, {
    "url": "assets/authorizedSignatureData-E5BXRYBP.js",
    "revision": null
  }, {
    "url": "assets/attendanceService-CpMSsLLz.js",
    "revision": null
  }, {
    "url": "assets/askSkyService-DR6gKL6U.js",
    "revision": null
  }, {
    "url": "assets/activity-lM2skF4u.js",
    "revision": null
  }, {
    "url": "assets/WhatsAppReminderModal-CVGRsAwL.js",
    "revision": null
  }, {
    "url": "assets/UPIQRCodeModal-BpVBqOjQ.js",
    "revision": null
  }, {
    "url": "assets/SwipeableRow-B4HdPz24.js",
    "revision": null
  }, {
    "url": "assets/StoryViewerModal-CkluRety.js",
    "revision": null
  }, {
    "url": "assets/SpotlightSearchModal-B1WsR1wY.js",
    "revision": null
  }, {
    "url": "assets/Skeletons-CdjZYqa8.js",
    "revision": null
  }, {
    "url": "assets/SettlementView-B5nEnHGj.js",
    "revision": null
  }, {
    "url": "assets/RoomAutopilotView-rK7AC_8g.js",
    "revision": null
  }, {
    "url": "assets/ReportView-DoKYJ1Z_.js",
    "revision": null
  }, {
    "url": "assets/PublicPagesModal-uFbNmY1w.js",
    "revision": null
  }, {
    "url": "assets/PersonalWalletView-CU6QQfwZ.js",
    "revision": null
  }, {
    "url": "assets/PersonalStatementModal-JBtpM180.js",
    "revision": null
  }, {
    "url": "assets/PersonalDueView-DEkhwGmh.js",
    "revision": null
  }, {
    "url": "assets/NoticeBoardView-DPMS94e4.js",
    "revision": null
  }, {
    "url": "assets/MusicStudioView-CC7E9oDs.js",
    "revision": null
  }, {
    "url": "assets/MessengerView-CLuxhc_f.js",
    "revision": null
  }, {
    "url": "assets/MessView-C4jNxge1.js",
    "revision": null
  }, {
    "url": "assets/MemberView-CV8j6uZW.js",
    "revision": null
  }, {
    "url": "assets/JobRegularView-NWroPgg5.js",
    "revision": null
  }, {
    "url": "assets/HiddenAdminPanelModal-B1w6zBGZ.js",
    "revision": null
  }, {
    "url": "assets/GroceryView-hDhv0jLA.js",
    "revision": null
  }, {
    "url": "assets/ExpenseView-DoTLb2RH.js",
    "revision": null
  }, {
    "url": "assets/ExpenseModal-DynqfQdN.js",
    "revision": null
  }, {
    "url": "assets/EmptyState-DPj1X5ln.js",
    "revision": null
  }, {
    "url": "assets/DashboardView-BiwWgVaO.js",
    "revision": null
  }, {
    "url": "assets/ConfirmModal-DJ3XqDPJ.js",
    "revision": null
  }, {
    "url": "assets/AuthContext-ZXtvSdnI.js",
    "revision": null
  }, {
    "url": "assets/AddMemberModal-DoSU2mJf.js",
    "revision": null
  }, {
    "url": "assets/AbsentReasonModal-DKsqAFcK.js",
    "revision": null
  }, {
    "url": "assets/AboutAndSettingsSection-CX9rZqrd.js",
    "revision": null
  }], {});
  workbox.cleanupOutdatedCaches();
  workbox.registerRoute(({
    url
  }) => url.pathname.startsWith("/api/"), new workbox.NetworkOnly(), 'GET');
  workbox.registerRoute(({
    url
  }) => url.pathname.startsWith("/api/"), new workbox.NetworkOnly(), 'POST');

}));
