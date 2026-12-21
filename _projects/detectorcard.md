---
layout: page
title: Detector Card
description: Beta particle detector and spectrometer on a business card, powered by room light
img: assets/img/Gallery/detectorcard_back.png
importance: 1
category: electrical engineering
tags: [electrical engineering, nuclear, solar]
related_publications: false
giscus_comments: true
---

A business card (88.9 × 50.8 mm) that detects beta particles. Four BPW34S PIN diodes on the back feed a charge amplifier, shaper and peak hold on OPA2379 nanopower op-amps. A TLV7031 comparator fires INT and a one-shot flashes an LED through a slot in the board on every hit, and an ADS1015 (I²C, 0x48) reads the held pulse height so a host can build an energy spectrum. A PowerFilm solar panel and a BQ25570 charger keep a thin EnerCera Li-ion cell topped up, with a USB-C edge tongue for charging from a cable. An NTAG I²C plus with a printed coil makes the card readable over NFC, and a Tag-Connect footprint carries VDD, SDA, SCL, INT, RST and GND. The analog front end is based on the <a href="https://github.com/ozel/DIY_particle_detector">CERN DIY Particle Detector</a> (CERN-OHL 1.2).

<div class="row justify-content-center">
    <div class="col-sm-6 mt-2 mt-md-0">
        {% include figure.liquid loading="eager" path="assets/img/Gallery/detectorcard_front.png" title="Detector Card, front" class="img-fluid rounded z-depth-1" %}
    </div>
    <div class="col-sm-6 mt-2 mt-md-0">
        {% include figure.liquid loading="eager" path="assets/img/Gallery/detectorcard_back.png" title="Detector Card, back" class="img-fluid rounded z-depth-1" %}
    </div>
</div>

### Board

{% include kicanvas.liquid src="/assets/kicad/detectorcard/detector-card.kicad_pcb" %}

### Schematic

{% include kicanvas.liquid src="/assets/kicad/detectorcard/detector-card.kicad_sch" %}

### 3D model

Every footprint is rendered, including DNP parts. Drag to orbit, scroll to zoom.

<model-viewer loading="lazy" src="{{ '/assets/kicad/detectorcard/detector-card.glb' | relative_url }}" alt="3D model of the Detector Card PCB" camera-controls auto-rotate auto-rotate-delay="0" rotation-per-second="12deg" camera-orbit="30deg 60deg auto" shadow-intensity="0.5" exposure="1.1" environment-image="neutral" style="width: 100%; height: 480px; background: #20242a; border-radius: .5rem;"></model-viewer>
<script>
  self.ModelViewerElement = self.ModelViewerElement || {};
  self.ModelViewerElement.meshoptDecoderLocation = "https://cdn.jsdelivr.net/npm/meshoptimizer@0.22.0/meshopt_decoder.js";
</script>
<script type="module" src="https://cdn.jsdelivr.net/npm/@google/model-viewer@4.0.0/dist/model-viewer.min.js"></script>

Design files: <a href="/assets/kicad/detectorcard/detector-card.kicad_pcb">detector-card.kicad_pcb</a>, <a href="/assets/kicad/detectorcard/detector-card.kicad_sch">detector-card.kicad_sch</a>, <a href="/assets/kicad/detectorcard/detector-card.glb">detector-card.glb</a>.
