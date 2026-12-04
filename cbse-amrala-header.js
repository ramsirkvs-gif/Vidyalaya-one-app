class AmralaProjectHeader extends HTMLElement {
  connectedCallback() {
    this.innerHTML = `
      <div class="amrala-leader">
        <span class="amrala-portrait" aria-hidden="true"></span>
        <strong>Shri T. Pritam Singh</strong>
        <small>Deputy Commissioner</small>
      </div>
      <div class="amrala-leader">
        <span class="amrala-portrait amrala-portrait--right" aria-hidden="true"></span>
        <strong>Shri Rajender Kumar</strong>
        <small>Assistant Commissioner</small>
      </div>
      <div class="amrala-message">
        <img class="amrala-team" src="portal-tile-amrala-team.jpg" width="800" height="267"
          alt="PM SHRI Kendriya Vidyalaya No. 1, Itanagar leadership team" loading="lazy" decoding="async">
        <strong>Umbrella Project · CCLE-TPE</strong>
        <p>Creating a conducive learning environment with teamwork, promptness and enthusiasm.</p>
      </div>`;
  }
}

customElements.define('amrala-project-header', AmralaProjectHeader);
