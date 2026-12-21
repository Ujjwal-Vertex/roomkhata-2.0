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
    "url": "assets/settlementService-NqIOYrSP.js",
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
    "url": "assets/pdfExport-CVuG2qgb.js",
    "revision": null
  }, {
    "url": "assets/messService-PnQwlT_v.js",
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
    "url": "assets/index-CGT9hlcO.js",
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
    "url": "assets/hisabCardGenerator-DPZOR6d5.js",
    "revision": null
  }, {
    "url": "assets/groceryService-4-9DYHOn.js",
    "revision": null
  }, {
    "url": "assets/file-text-kB4z1qCC.js",
    "revision": null
  }, {
    "url": "assets/export-ugGBuFZC.js",
    "revision": null
  }, {
    "url": "assets/expenseService-BD7jajL6.js",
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
    "url": "assets/attendanceService-DROW872d.js",
    "revision": null
  }, {
    "url": "assets/askSkyService-FFtsjTlv.js",
    "revision": null
  }, {
    "url": "assets/activity-lM2skF4u.js",
    "revision": null
  }, {
    "url": "assets/WhatsAppReminderModal-BWyQfbbz.js",
    "revision": null
  }, {
    "url": "assets/UPIQRCodeModal-91snwHwP.js",
    "revision": null
  }, {
    "url": "assets/SwipeableRow-xIaBcD3o.js",
    "revision": null
  }, {
    "url": "assets/StoryViewerModal-BbypM8mU.js",
    "revision": null
  }, {
    "url": "assets/SpotlightSearchModal-DpJ6xPSd.js",
    "revision": null
  }, {
    "url": "assets/Skeletons-CGOuWt52.js",
    "revision": null
  }, {
    "url": "assets/SettlementView-BnfdcDro.js",
    "revision": null
  }, {
    "url": "assets/RoomAutopilotView-P9lEwc65.js",
    "revision": null
  }, {
    "url": "assets/ReportView-DhRx05z-.js",
    "revision": null
  }, {
    "url": "assets/PublicPagesModal-B0WlSxKM.js",
    "revision": null
  }, {
    "url": "assets/PersonalWalletView-fAOQAFCW.js",
    "revision": null
  }, {
    "url": "assets/PersonalStatementModal-ChFwwYfO.js",
    "revision": null
  }, {
    "url": "assets/PersonalDueView-D15FR75N.js",
    "revision": null
  }, {
    "url": "assets/NoticeBoardView-Dk1LU1Ax.js",
    "revision": null
  }, {
    "url": "assets/MusicStudioView-CBHIRmvM.js",
    "revision": null
  }, {
    "url": "assets/MessengerView-BkCTZCJH.js",
    "revision": null
  }, {
    "url": "assets/MessView-BFCeuu6_.js",
    "revision": null
  }, {
    "url": "assets/MemberView-uD24kcdW.js",
    "revision": null
  }, {
    "url": "assets/JobRegularView-C42qURTL.js",
    "revision": null
  }, {
    "url": "assets/HiddenAdminPanelModal-B-HL6oMF.js",
    "revision": null
  }, {
    "url": "assets/GroceryView-DR0eUwNZ.js",
    "revision": null
  }, {
    "url": "assets/ExpenseView-De_M0jIz.js",
    "revision": null
  }, {
    "url": "assets/ExpenseModal-C-R9PKaC.js",
    "revision": null
  }, {
    "url": "assets/EmptyState-EzgSzA_Z.js",
    "revision": null
  }, {
    "url": "assets/DashboardView-DK4GI1bw.js",
    "revision": null
  }, {
    "url": "assets/ConfirmModal-FIulwZVO.js",
    "revision": null
  }, {
    "url": "assets/AuthContext-ZXtvSdnI.js",
    "revision": null
  }, {
    "url": "assets/AddMemberModal-DpYY67Wa.js",
    "revision": null
  }, {
    "url": "assets/AbsentReasonModal-B10lnzWN.js",
    "revision": null
  }, {
    "url": "assets/AboutAndSettingsSection-A8aY1g-4.js",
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
