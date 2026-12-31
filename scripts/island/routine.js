// Phase and weather use island values, including manual climate overrides.
export function routineChoices(phase,weather,mood){
 if(phase===3)return ['bed','sofa','tea']
 if(weather===2||weather===5||weather===3)return ['tea','sofa','study']
 if(mood< -10)return ['sofa','tea','pond']
 if(phase===2)return ['sunset','pier','tea']
 if(phase===0)return ['stretch','garden','flowers','tea']
 return mood>10?['wave','beach','garden','pier']:['pond','flowers','study','tea','beach']
}
