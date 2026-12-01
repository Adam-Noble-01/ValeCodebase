#!/usr/bin/env python3
# =============================================================================
# VALEVISION DETAIL LIBRARY - API ENTRY POINT (gunicorn wsgi:app)
# =============================================================================
#
# FILE       : wsgi.py
# MODULE     : Api__ValeVision__DetailLibrary
# AUTHOR     : Adam Noble - Noble Architecture
# PURPOSE    : The Flask app behind https://app.valegardenhouses.com/detail-library/api/ -
#              Object Library 2.1 records, 3D detail maquette bundles, thumbnail
#              saves, gated Employee+ SketchUp/CAD downloads, and revocable
#              Client Share Links
# CREATED    : 01-Dec-2026
#
# DESCRIPTION:
# - nginx proxies /detail-library/api/ to 127.0.0.1:8007/api/ (systemd unit
#   vale@ValeVision__DetailLibrary). Locally, ValeDev__LocalServer__.py mounts
#   it under /detail-library/api/ automatically from VirtualServerManager__UrlRoutes__.json.
# - LIGHT ON THE SERVER: reads and writes small JSON records, saves small WebP
#   thumbnails, and hands private .skp/.dxf files over to nginx via
#   X-Accel-Redirect: /_internal/...; all 3D PBR rendering runs in the browser
#   via ValeVision 3D's shared MaxEngine.
#
# =============================================================================

import os
import sys
from pathlib import Path

HERE = Path(__file__).resolve().parent
for p in (HERE, HERE.parent / 'Api__Shared'):
    if str(p) not in sys.path:
        sys.path.insert(0, str(p))

from flask import Flask, jsonify                                                  # noqa: E402
from werkzeug.middleware.proxy_fix import ProxyFix                                # noqa: E402

from ValeShared__Accounts__ import Na__Accounts__Blueprint                        # noqa: E402
from ValeShared__Activity__ import Na__Activity__Blueprint                        # noqa: E402
from DetailLibrary__Api__ClientLinks__ import detail_client_links_api, install_guard  # noqa: E402
from DetailLibrary__Api__CustomDemos__ import detail_custom_demos_api             # noqa: E402
from DetailLibrary__Api__Library__ import detail_library_api                      # noqa: E402


def create_app() -> Flask:
    app = Flask('ValeVisionDetailLibrary')
    app.config['MAX_CONTENT_LENGTH'] = 25 * 1024 * 1024                           # <-- Thumbnails and detail JSON payloads
    app.json.sort_keys = False
    app.wsgi_app = ProxyFix(app.wsgi_app, x_for=1, x_proto=1, x_host=1)

    app.config['VALE_ACTIVITY_APP'] = 'ValeVision Detail Library'
    app.register_blueprint(Na__Accounts__Blueprint, url_prefix='/api/accounts')
    app.register_blueprint(Na__Activity__Blueprint, url_prefix='/api/activity')
    app.register_blueprint(detail_library_api)
    app.register_blueprint(detail_client_links_api)
    app.register_blueprint(detail_custom_demos_api)

    install_guard(app)

    @app.errorhandler(404)
    def not_found(_e):
        return jsonify({'ok': False, 'error': 'no such API route'}), 404

    @app.errorhandler(405)
    def not_allowed(_e):
        return jsonify({'ok': False, 'error': 'method not allowed'}), 405

    @app.errorhandler(413)
    def too_large(_e):
        return jsonify({'ok': False, 'error': 'Payload exceeds 25 MB limit.'}), 413

    return app


app = create_app()


if __name__ == '__main__':
    app.run(host='127.0.0.1', port=int(os.environ.get('VALE_PORT') or 8007), debug=False)
