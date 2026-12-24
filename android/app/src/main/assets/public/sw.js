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
    "url": "assets/zap-EbaUa38y.js",
    "revision": null
  }, {
    "url": "assets/workbox-window.prod.es5-Bd17z0YL.js",
    "revision": null
  }, {
    "url": "assets/wifi-CKK0omd6.js",
    "revision": null
  }, {
    "url": "assets/web-BUGTBmuh.js",
    "revision": null
  }, {
    "url": "assets/type-BDhGR81B.js",
    "revision": null
  }, {
    "url": "assets/trending-up-BlHiyAfW.js",
    "revision": null
  }, {
    "url": "assets/square-Bsf_isw3.js",
    "revision": null
  }, {
    "url": "assets/spendInsights-DeeATr4W.js",
    "revision": null
  }, {
    "url": "assets/sliders-vertical-1hcxWvvZ.js",
    "revision": null
  }, {
    "url": "assets/shield-alert-C_-qAU96.js",
    "revision": null
  }, {
    "url": "assets/share-2-DuWmdexD.js",
    "revision": null
  }, {
    "url": "assets/settlementService-Dn807LfZ.js",
    "revision": null
  }, {
    "url": "assets/rotate-ccw-BDgyAwgw.js",
    "revision": null
  }, {
    "url": "assets/rolldown-runtime-B0Z9INg1.js",
    "revision": null
  }, {
    "url": "assets/repeat-BrKhQshz.js",
    "revision": null
  }, {
    "url": "assets/qr-code-C3Qycf0U.js",
    "revision": null
  }, {
    "url": "assets/purify.es-Bvo9QlJ8.js",
    "revision": null
  }, {
    "url": "assets/preload-helper-BZ1Pz5am.js",
    "revision": null
  }, {
    "url": "assets/pen-CfsmHjOv.js",
    "revision": null
  }, {
    "url": "assets/pdfExport-DmFhZxHk.js",
    "revision": null
  }, {
    "url": "assets/messService-C-4jQDYP.js",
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
    "url": "assets/index-DkPNOBpW.css",
    "revision": null
  }, {
    "url": "assets/index-DS5KDk7f.js",
    "revision": null
  }, {
    "url": "assets/imageCompressor-Cb5f9-Cl.js",
    "revision": null
  }, {
    "url": "assets/image-BPOv1PI3.js",
    "revision": null
  }, {
    "url": "assets/html2canvas-Kp2qyQdA.js",
    "revision": null
  }, {
    "url": "assets/hisabCardGenerator-BHqXwo4Y.js",
    "revision": null
  }, {
    "url": "assets/file-text-B5-QrOiR.js",
    "revision": null
  }, {
    "url": "assets/file-spreadsheet-CokY_Jh1.js",
    "revision": null
  }, {
    "url": "assets/export-CouNkgQP.js",
    "revision": null
  }, {
    "url": "assets/definitions-h1mIKS9c.js",
    "revision": null
  }, {
    "url": "assets/createLucideIcon-CGdoat0A.js",
    "revision": null
  }, {
    "url": "assets/cleanData-B9ZXlnlX.js",
    "revision": null
  }, {
    "url": "assets/circle-question-mark-Chv8jzW0.js",
    "revision": null
  }, {
    "url": "assets/circle-check-big-BwF5ULNy.js",
    "revision": null
  }, {
    "url": "assets/calendar-CNiwfz1G.js",
    "revision": null
  }, {
    "url": "assets/budgetService-CrTRqxe7.js",
    "revision": null
  }, {
    "url": "assets/authorizedSignatureData-E5BXRYBP.js",
    "revision": null
  }, {
    "url": "assets/attendanceService-Cbjl1kGK.js",
    "revision": null
  }, {
    "url": "assets/askSkyService-C3twZONA.js",
    "revision": null
  }, {
    "url": "assets/activity-gWZgSvuf.js",
    "revision": null
  }, {
    "url": "assets/WhatsAppReminderModal-N7mA1227.js",
    "revision": null
  }, {
    "url": "assets/UPIQRCodeModal-CjRdZBpo.js",
    "revision": null
  }, {
    "url": "assets/SwipeableRow-DuCtEH_5.js",
    "revision": null
  }, {
    "url": "assets/SpotlightSearchModal-DfXuOO0p.js",
    "revision": null
  }, {
    "url": "assets/Skeletons-Dstt2Fwo.js",
    "revision": null
  }, {
    "url": "assets/SettlementView-DmrU1ROR.js",
    "revision": null
  }, {
    "url": "assets/RoomContext-DQ-A7Sch.js",
    "revision": null
  }, {
    "url": "assets/RoomAutopilotView-DQaAkEaz.js",
    "revision": null
  }, {
    "url": "assets/ReportView-DuSlTsOv.js",
    "revision": null
  }, {
    "url": "assets/PublicPagesModal-BiRIX6ag.js",
    "revision": null
  }, {
    "url": "assets/PersonalWalletView-C70BosSX.js",
    "revision": null
  }, {
    "url": "assets/PersonalStatementModal-Dn0_t9W-.js",
    "revision": null
  }, {
    "url": "assets/PersonalDueView-aoIGidXA.js",
    "revision": null
  }, {
    "url": "assets/NoticeBoardView-BjTVWvYA.js",
    "revision": null
  }, {
    "url": "assets/MyFilesView-D6lhJNyh.js",
    "revision": null
  }, {
    "url": "assets/MusicStudioView-B4NWgCYt.js",
    "revision": null
  }, {
    "url": "assets/MessengerView-D3yyn3oc.js",
    "revision": null
  }, {
    "url": "assets/MessView-DYRPYkoB.js",
    "revision": null
  }, {
    "url": "assets/MemberView-DouS610D.js",
    "revision": null
  }, {
    "url": "assets/JobRegularView-CKQv39nb.js",
    "revision": null
  }, {
    "url": "assets/HiddenAdminPanelModal-BRMxepub.js",
    "revision": null
  }, {
    "url": "assets/GroceryView-CJQa9BBh.js",
    "revision": null
  }, {
    "url": "assets/ExpenseView-DbMb_Js3.js",
    "revision": null
  }, {
    "url": "assets/ExpenseModal-BNX7ThKm.js",
    "revision": null
  }, {
    "url": "assets/EmptyState-CgzB6asm.js",
    "revision": null
  }, {
    "url": "assets/DashboardView-DveEjpvn.js",
    "revision": null
  }, {
    "url": "assets/ConfirmModal-DOtsf3CM.js",
    "revision": null
  }, {
    "url": "assets/AuthContext-CCxSBE7_.js",
    "revision": null
  }, {
    "url": "assets/AddMemberModal-Cdn6-_h3.js",
    "revision": null
  }, {
    "url": "assets/AbsentReasonModal-DzHOcYKS.js",
    "revision": null
  }, {
    "url": "assets/AboutAndSettingsSection-DHOPrYmF.js",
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
