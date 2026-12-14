import { ChangeDetectionStrategy, Component } from '@angular/core';
import { GraphExplorer } from './explorer/graph-explorer';

@Component({
  selector: 'app-root',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [GraphExplorer],
  template: '<app-graph-explorer />',
})
export class App {}
