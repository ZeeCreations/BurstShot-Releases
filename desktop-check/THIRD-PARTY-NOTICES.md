# Third-party software in BurstShot

BurstShot includes these programs. Each keeps its own licence.

## FFmpeg 8.1.2 (LGPL 2.1 or later)

BurstShot runs a separate `ffmpeg` program to write MP4 files. It is built from the unmodified FFmpeg 8.1.2 source,
without any GPL or nonfree part and without network code. FFmpeg is a trademark of Fabrice Bellard. The complete source
is attached to every BurstShot release as `ffmpeg-8.1.2-source.tar.xz`, with
the OpenH264 source as `openh264-sys2-0.9.10-source.tar.gz` and the build script as `ffmpeg-8.1.2-build.sh`. You may replace the `ffmpeg` program in
BurstShot's `engine` folder with your own build. Licence text: https://www.gnu.org/licenses/old-licenses/lgpl-2.1.html

## OpenH264 (BSD 2-Clause), built into the ffmpeg program

Copyright (c) 2013, Cisco Systems. All rights reserved.

Redistribution and use in source and binary forms, with or without modification, are permitted provided that the
following conditions are met:

- Redistributions of source code must retain the above copyright notice, this list of conditions and the following
  disclaimer.
- Redistributions in binary form must reproduce the above copyright notice, this list of conditions and the following
  disclaimer in the documentation and/or other materials provided with the distribution.

THIS SOFTWARE IS PROVIDED BY THE COPYRIGHT HOLDERS AND CONTRIBUTORS "AS IS" AND ANY EXPRESS OR IMPLIED WARRANTIES,
INCLUDING, BUT NOT LIMITED TO, THE IMPLIED WARRANTIES OF MERCHANTABILITY AND FITNESS FOR A PARTICULAR PURPOSE ARE
DISCLAIMED. IN NO EVENT SHALL THE COPYRIGHT HOLDER OR CONTRIBUTORS BE LIABLE FOR ANY DIRECT, INDIRECT, INCIDENTAL,
SPECIAL, EXEMPLARY, OR CONSEQUENTIAL DAMAGES (INCLUDING, BUT NOT LIMITED TO, PROCUREMENT OF SUBSTITUTE GOODS OR
SERVICES; LOSS OF USE, DATA, OR PROFITS; OR BUSINESS INTERRUPTION) HOWEVER CAUSED AND ON ANY THEORY OF LIABILITY, WHETHER
IN CONTRACT, STRICT LIABILITY, OR TORT (INCLUDING NEGLIGENCE OR OTHERWISE) ARISING IN ANY WAY OUT OF THE USE OF THIS
SOFTWARE, EVEN IF ADVISED OF THE POSSIBILITY OF SUCH DAMAGE.

## Electron (MIT) and Chromium

See `LICENSE.electron.txt` and `LICENSES.chromium.html` next to the program.
