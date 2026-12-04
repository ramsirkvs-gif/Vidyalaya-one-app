class AmralaProjectHeader extends HTMLElement {
  connectedCallback() {
    this.innerHTML = `
      <div class="amrala-leader">
        <span class="amrala-portrait" aria-hidden="true"></span>
        <strong>Shri T. Pritam Singh</strong>
        <small>Deputy Commissioner</small>
      </div>
      <div class="amrala-message">
        <strong>Amrala Project · CCLE-TPE</strong>
        <p>Creating a conducive learning environment with teamwork, promptness and enthusiasm.</p>
      </div>
      <div class="amrala-leader">
        <span class="amrala-portrait amrala-portrait--right" aria-hidden="true"></span>
        <strong>Shri Rajender Kumar</strong>
        <small>Assistant Commissioner</small>
      </div>`;
  }
}

customElements.define('amrala-project-header', AmralaProjectHeader);
