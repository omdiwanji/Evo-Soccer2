class DisplayName {
  static clean(value) {
    if (typeof value!=='string' || value.length>256 || /[\p{Cc}\p{Cf}]/u.test(value)) return '';
    const name=value.normalize('NFC').trim().replace(/\s+/gu,' ');
    const length=Array.from(name).length;
    return length>=3 && length<=16 && /[^\p{M}\s]/u.test(name) ? name : '';
  }

  constructor(game) {
    this.players=game.duelPlayers; const key='evo-display-name';
    let stored;
    try { stored=localStorage.getItem(key); } catch {}
    this.value=DisplayName.clean(stored)||'NovaStriker';
    const heading=document.getElementById('display-name');
    const editor=this.dialog=document.getElementById('name-editor');
    const input=editor.querySelector('input');
    const edit=document.querySelector('.name-edit');
    this.roomEdit=edit.cloneNode(true);
    const refresh=()=>{
      heading.textContent=this.value;
      game.duelPlayers[0].setName(this.value);
      game.privateMatch.nextPulse=0;
      game.privateMatch.renderRoom();
    };
    refresh();
    edit.onclick=this.roomEdit.onclick=()=>{
      input.value=this.value;
      input.setCustomValidity('');
      editor.showModal();
      input.select();
    };
    editor.onkeydown=event=>event.stopPropagation();
    input.oninput=()=>input.setCustomValidity('');
    editor.querySelector('button').onclick=()=>editor.close();
    editor.querySelector('form').onsubmit=event=>{
      event.preventDefault();
      const name=DisplayName.clean(input.value);
      if (!name) {
        input.setCustomValidity('Enter 3–16 visible characters.');
        input.reportValidity();
        return;
      }
      this.value=name;
      try { localStorage.setItem(key,name); }
      catch { game.lobbyNotice('Name changed for this session only.'); }
      editor.close();
      refresh();
    };
  }

  assign(player,otherName) {
    player.setName(this.value);
    this.players.find(actor=>actor!==player).setName(otherName||'NovaStriker');
  }
}
