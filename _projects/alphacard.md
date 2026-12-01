---
layout: page
title: Alpha Card
description: Solar-powered alpha particle detector and spectrometer on a business card
img: assets/img/Gallery/alphacard_front.png
importance: 1
category: electrical engineering
tags: [electrical engineering, nuclear, solar]
related_publications: false
giscus_comments: true
---

A business card that detects alpha particles. An LED flashes and a piezo ticks on every hit, and a phone, Pi or microcontroller can read pulse heights over I²C to build an energy spectrum. It runs off a strip of solar cells charging a supercap, so there's no battery to go flat in a drawer. Made as Mithras Industrial business cards.

Status: schematic done, board in layout. Not fabbed yet.

<div class="row justify-content-center">
    <div class="col-sm-6 mt-2 mt-md-0">
        {% include figure.liquid loading="eager" path="assets/img/Gallery/alphacard_front.png" title="Alpha Card, front" class="img-fluid rounded z-depth-1" %}
    </div>
    <div class="col-sm-6 mt-2 mt-md-0">
        {% include figure.liquid loading="eager" path="assets/img/Gallery/alphacard_back.png" title="Alpha Card, back" class="img-fluid rounded z-depth-1" %}
    </div>
</div>

**Sensor and front end.** The front end is the alpha variant of the <a href="https://github.com/ozel/DIY_particle_detector">CERN DIY Particle Detector</a> V1.2 (CERN-OHL 1.2), reworked for a ~2.7 V nanopower budget. A BPX61 PIN diode with its glass window removed sits in a hole through the card, with BPW34s alongside for electrons. A charge-sensitive amplifier and CR-RC shaper turn each hit into a pulse (a 5 MeV alpha is about 221 fC).

**Counting and spectroscopy.** The back end follows my <a href="/projects/gammaspectroscopy/">gamma spectrometer</a>: a comparator fires INT on every pulse, a one-shot drives the LED and piezo, and a peak sample-and-hold feeds an ADS1015 so a host can read the pulse height and reset the hold. The host link is a Tag-Connect footprint (VDD, SDA, SCL, INT, RST, GND), and an NTAG I²C plus chip with a printed antenna coil on the back makes the card readable over NFC.

**Power.** Six KXOB25 solar cells feed a BQ25570 MPPT charger (power path after <a href="/projects/micromppt/">MicroMPPT</a>) that fills a CAP-XX HA230F supercap sitting in a board cutout, with a PCB-edge USB-C tongue for charging in the dark. VBAT_OK gates the analog rail, so indoors the card runs in bursts.

### Board

{% include kicanvas.liquid src="/assets/kicad/alphacard/alpha-card.kicad_pcb" %}

### Schematic

{% include kicanvas.liquid src="/assets/kicad/alphacard/alpha-card.kicad_sch" %}

### 3D model

Every footprint is rendered, including DNP parts. Drag to orbit, scroll to zoom.

<model-viewer src="{{ '/assets/kicad/alphacard/alpha-card.glb' | relative_url }}" alt="3D model of the Alpha Card PCB" camera-controls auto-rotate auto-rotate-delay="0" rotation-per-second="12deg" camera-orbit="30deg 60deg auto" shadow-intensity="0.5" exposure="1.1" environment-image="neutral" style="width: 100%; height: 480px; background: #20242a; border-radius: .5rem;"></model-viewer>
<script>
  self.ModelViewerElement = self.ModelViewerElement || {};
  self.ModelViewerElement.meshoptDecoderLocation = "https://cdn.jsdelivr.net/npm/meshoptimizer@0.22.0/meshopt_decoder.js";
</script>
<script type="module" src="https://cdn.jsdelivr.net/npm/@google/model-viewer@4.0.0/dist/model-viewer.min.js"></script>

Design files: <a href="/assets/kicad/alphacard/alpha-card.kicad_pcb">alpha-card.kicad_pcb</a>, <a href="/assets/kicad/alphacard/alpha-card.kicad_sch">alpha-card.kicad_sch</a>, <a href="/assets/kicad/alphacard/alpha-card.glb">alpha-card.glb</a>. Saved by a KiCad 10 nightly.
