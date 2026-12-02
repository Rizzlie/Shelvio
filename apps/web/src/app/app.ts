import { Component } from '@angular/core';
import { RouterOutlet } from '@angular/router';

@Component({
  imports: [RouterOutlet],
  selector: 'app-root',
  template: '<router-outlet />',
  // The full height, so the signed-in shell's sidebar runs to the bottom of the window.
  styles: `
    :host {
      display: block;
      height: 100%;
    }
  `,
})
export class App {}
