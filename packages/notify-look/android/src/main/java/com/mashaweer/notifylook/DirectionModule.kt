package com.mashaweer.notifylook

import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

/**
 * Does nothing but be there. A build that has it leaves the reading direction to the app, so the app
 * offers English in it. Older builds turn right to left on natively at every start.
 */
class DirectionModule : Module() {
  override fun definition() = ModuleDefinition {
    Name("MashaweerDirection")
  }
}
