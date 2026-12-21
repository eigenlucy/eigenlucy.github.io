---
layout: page
title: Microradio
description: Candle-shaped micro FM transmitter after Tetsuo Kogawa
img: assets/img/Gallery/microradio_front.png
importance: 1
category: electrical engineering
tags: [electrical engineering, rf]
related_publications: false
giscus_comments: true
---

A candle-shaped FM transmitter (88–108 MHz) after Tetsuo Kogawa's micro radio design: discrete oscillator, driver and PA, with a few changes. The obsolete transistors are replaced, a 7-pole harmonic low-pass filter is added, and there's an audio front end with an on-board electret mic and a 1/4" input that takes a guitar or bass directly. A HI / MICRO switch picks between about 1–3 W and a relay-switched 31 dB pad for micro-power. The antenna comes out the top on a BNC as the wick, and an amber flame LED lights when there's RF on it.

<div class="row justify-content-center">
    <div class="col-sm-5 mt-2 mt-md-0">
        {% include figure.liquid loading="eager" path="assets/img/Gallery/microradio_front.png" title="Microradio, front" class="img-fluid rounded z-depth-1" %}
    </div>
    <div class="col-sm-5 mt-2 mt-md-0">
        {% include figure.liquid loading="eager" path="assets/img/Gallery/microradio_back.png" title="Microradio, back" class="img-fluid rounded z-depth-1" %}
    </div>
</div>

### Board

{% include kicanvas.liquid src="/assets/kicad/microradio/microradio.kicad_pcb" %}

### Schematic

{% include kicanvas.liquid src="/assets/kicad/microradio/microradio.kicad_sch" %}

### 3D model

Every footprint is rendered, including DNP parts. Drag to orbit, scroll to zoom.

<model-viewer src="{{ '/assets/kicad/microradio/microradio.glb' | relative_url }}" alt="3D model of the Microradio PCB" camera-controls auto-rotate auto-rotate-delay="0" rotation-per-second="12deg" camera-orbit="30deg 60deg auto" shadow-intensity="0.5" exposure="1.1" environment-image="neutral" style="width: 100%; height: 480px; background: #20242a; border-radius: .5rem;"></model-viewer>
<script>
  self.ModelViewerElement = self.ModelViewerElement || {};
  self.ModelViewerElement.meshoptDecoderLocation = "https://cdn.jsdelivr.net/npm/meshoptimizer@0.22.0/meshopt_decoder.js";
</script>
<script type="module" src="https://cdn.jsdelivr.net/npm/@google/model-viewer@4.0.0/dist/model-viewer.min.js"></script>

Design files: <a href="/assets/kicad/microradio/microradio.kicad_pcb">microradio.kicad_pcb</a>, <a href="/assets/kicad/microradio/microradio.kicad_sch">microradio.kicad_sch</a>, <a href="/assets/kicad/microradio/microradio.glb">microradio.glb</a>.
