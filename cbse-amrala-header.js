class AmralaProjectHeader extends HTMLElement {
  connectedCallback() {
    this.innerHTML = `
      <div class="amrala-message">
        <img class="amrala-team" src="portal-tile-amrala-team.jpg" width="800" height="267"
          alt="PM SHRI Kendriya Vidyalaya No. 1, Itanagar leadership team" loading="lazy" decoding="async">
        <strong>Umbrella Project · CCLE-TPE</strong>
        <p>Creating a conducive learning environment with teamwork, promptness and enthusiasm.</p>
      </div>`;
  }
}

customElements.define('amrala-project-header', AmralaProjectHeader);
